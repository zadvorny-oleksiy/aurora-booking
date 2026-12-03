"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";

import { zodErrors, type ActionState } from "@/lib/action-state";
import { getSalonTimeZone } from "@/lib/env";
import { adminCreateBookingSchema, updateBookingStatusSchema } from "@/lib/validation/admin";
import { parseTimeOfDay, zonedTimeToUtc } from "@/lib/zoned-time";
import { requireAdminWriter } from "@/server/admin";
import { sendBookingConfirmation } from "@/server/bookings";
import { createCancelToken } from "@/server/cancel-tokens";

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

  const parsed = updateBookingStatusSchema.safeParse({
    bookingId: text(formData, "bookingId"),
    status: text(formData, "status"),
  });
  if (!parsed.success) return zodErrors(parsed.error);
  const { bookingId, status } = parsed.data;

  const cancelled = status === "cancelled";
  const { error } = await auth.context.supabase
    .from("bookings")
    .update({
      status,
      cancelled_at: cancelled ? new Date().toISOString() : null,
      // A cancelled booking's email link must stop working.
      ...(cancelled ? { cancel_token_hash: null } : {}),
    })
    .eq("id", bookingId);

  if (error?.code === EXCLUSION_VIOLATION) {
    return { error: "This time is now taken by another booking, so it cannot be restored." };
  }
  if (error) throw error;

  revalidatePath("/admin", "layout");
  return { message: "Status saved." };
}

/** A booking entered by an admin, e.g. after a phone call. The customer gets the usual email. */
export async function createAdminBooking(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const auth = await requireAdminWriter();
  if (!auth.ok) return { error: auth.error };
  const { supabase } = auth.context;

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
    return zodErrors(parsed.error, {
      customerName: "Name",
      customerEmail: "Email",
      customerPhone: "Phone",
      time: "Time",
    });
  }
  const input = parsed.data;

  const { data: link } = await supabase
    .from("staff_services")
    .select("services(duration_min)")
    .eq("staff_id", input.staffId)
    .eq("service_id", input.serviceId)
    .maybeSingle();
  if (!link) return { error: "This specialist does not offer this service." };

  const startsAt = zonedTimeToUtc(
    input.date,
    parseTimeOfDay(input.time),
    getSalonTimeZone(),
    "reject",
  );
  if (!startsAt) return { error: "This local time does not exist (the clocks change that night)." };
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
    })
    .select("id")
    .single();

  if (error?.code === EXCLUSION_VIOLATION) {
    return { error: "This specialist already has a booking at that time." };
  }
  if (error) throw error;

  after(() =>
    sendBookingConfirmation(data.id, cancel.token).catch((e) =>
      console.error("[email] admin booking confirmation:", e),
    ),
  );
  revalidatePath("/admin", "layout");
  redirect(`/admin/bookings/${data.id}`);
}
