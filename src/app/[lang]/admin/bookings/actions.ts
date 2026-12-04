"use server";

import { after } from "next/server";

import { getRequestT, redirectTo, revalidateLocalized } from "@/i18n/server";
import { zodErrors, type ActionState } from "@/lib/action-state";
import { getSalonTimeZone } from "@/lib/env";
import { adminCreateBookingSchema, updateBookingStatusSchema } from "@/lib/validation/admin";
import { parseTimeOfDay, zonedTimeToUtc } from "@/lib/zoned-time";
import { requireAdminWriter } from "@/server/admin";
import { sendBookingConfirmation } from "@/server/bookings";
import { createCancelToken } from "@/server/cancel-tokens";
import { notifyPush } from "@/server/push";

const EXCLUSION_VIOLATION = "23P01";

function text(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/** Status change by an admin. The admin's own session is used, so RLS applies. */
export async function updateBookingStatus(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const auth = await requireAdminWriter();
  if (!auth.ok) return { error: auth.error };
  const { t } = await getRequestT();

  const parsed = updateBookingStatusSchema.safeParse({
    bookingId: text(formData, "bookingId"),
    status: text(formData, "status"),
  });
  if (!parsed.success) return zodErrors(parsed.error, t);
  const { bookingId, status } = parsed.data;

  const cancelled = status === "cancelled";
  const { supabase } = auth.context;
  // Only an upcoming confirmed booking that the salon cancels now triggers a notification.
  const { data: before } = await supabase
    .from("bookings")
    .select("status, starts_at")
    .eq("id", bookingId)
    .maybeSingle();
  const { data: updated, error } = await supabase
    .from("bookings")
    .update({
      status,
      cancelled_at: cancelled ? new Date().toISOString() : null,
      // A cancelled booking's email link must stop working.
      ...(cancelled ? { cancel_token_hash: null } : {}),
    })
    .eq("id", bookingId)
    .select("id, customer_id, starts_at, services(name, name_uk), staff(name)")
    .maybeSingle();

  if (error?.code === EXCLUSION_VIOLATION) {
    return { error: t.admin.booking.cannotRestore };
  }
  if (error) throw error;

  const salonCancelled =
    cancelled &&
    before?.status === "confirmed" &&
    new Date(before.starts_at).getTime() > Date.now() &&
    updated;
  // Tell the customer's phone (if they use the app); after the response, never blocking it.
  if (salonCancelled) after(() => notifyPush(salonCancelled, "cancelled_by_salon"));

  revalidateLocalized("/admin", "layout");
  return { message: t.admin.booking.statusSaved };
}

/** A booking entered by an admin, e.g. after a phone call. The customer gets the usual email. */
export async function createAdminBooking(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const auth = await requireAdminWriter();
  if (!auth.ok) return { error: auth.error };
  const { supabase } = auth.context;
  const { locale, t } = await getRequestT();
  const tn = t.admin.newBooking;

  const parsed = adminCreateBookingSchema.safeParse(
    Object.fromEntries(
      [
        "serviceId",
        "staffId",
        "date",
        "time",
        "customerName",
        "customerEmail",
        "customerPhone",
      ].map((key) => [key, text(formData, key)]),
    ),
  );
  if (!parsed.success) {
    return zodErrors(parsed.error, t, {
      customerName: tn.customerName,
      customerEmail: tn.customerEmail,
      customerPhone: tn.customerPhone,
      time: tn.startTime,
    });
  }
  const input = parsed.data;

  const { data: link } = await supabase
    .from("staff_services")
    .select("services(duration_min)")
    .eq("staff_id", input.staffId)
    .eq("service_id", input.serviceId)
    .maybeSingle();
  if (!link) return { error: tn.notOffered };

  const startsAt = zonedTimeToUtc(
    input.date,
    parseTimeOfDay(input.time),
    getSalonTimeZone(),
    "reject",
  );
  if (!startsAt) return { error: tn.noSuchTime };
  const endsAt = new Date(startsAt.getTime() + link.services.duration_min * 60_000);

  const cancel = createCancelToken();
  const { data, error } = await supabase
    .from("bookings")
    .insert({
      service_id: input.serviceId,
      staff_id: input.staffId,
      customer_name: input.customerName,
      customer_email: input.customerEmail,
      customer_phone: input.customerPhone,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
      cancel_token_hash: cancel.hash,
      cancel_token_expires_at: startsAt.toISOString(),
      // The customer's emails come in the language the admin entered the booking in.
      locale,
    })
    .select("id")
    .single();

  if (error?.code === EXCLUSION_VIOLATION) {
    return { error: tn.overlap };
  }
  if (error) throw error;

  after(() =>
    sendBookingConfirmation(data.id, cancel.token).catch((e) =>
      console.error("[email] admin booking confirmation:", e),
    ),
  );
  revalidateLocalized("/admin", "layout");
  return redirectTo(`/admin/bookings/${data.id}`);
}
