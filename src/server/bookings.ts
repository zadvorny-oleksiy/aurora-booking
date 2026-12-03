import "server-only";

import { createHash } from "node:crypto";

import { bookingRules } from "@/lib/booking-rules";
import { getSalonTimeZone } from "@/lib/env";
import type { CreateBookingInput } from "@/lib/validation/booking";
import { zonedDate } from "@/lib/zoned-time";
import { getAvailability } from "@/server/availability";
import { createAdminClient } from "@/server/supabase-admin";

export type CreateBookingResult =
  { ok: true; bookingId: string } | { ok: false; reason: "rate_limited" | "slot_unavailable" };

const EXCLUSION_VIOLATION = "23P01";

/** One-way hash, so raw IP and email addresses are never stored in the rate-limit table. */
function rateLimitKey(kind: string, value: string) {
  return `${kind}:${createHash("sha256").update(value).digest("hex")}`;
}

/**
 * Creates a booking after the input has been validated with Zod.
 *
 * 1. Rate limit per IP address and per email address.
 * 2. Recalculate free slots on the server — never trust the time the browser sent.
 * 3. Insert. If someone took the same slot a moment earlier, the database's exclusion constraint
 *    rejects the insert (23P01) and, for "any staff member", the next free person is tried.
 *
 * Uses the secret-key client because guests have no INSERT privilege on bookings (by design:
 * otherwise anyone could skip steps 1–2 by calling the API directly).
 */
export async function createBooking(
  input: CreateBookingInput,
  context: { clientIp: string; customerId: string | null },
  now = new Date(),
): Promise<CreateBookingResult> {
  const admin = createAdminClient();
  const { perIp, perEmail } = bookingRules.rateLimit;

  for (const [key, limit] of [
    [rateLimitKey("booking-ip", context.clientIp), perIp],
    [rateLimitKey("booking-email", input.customerEmail), perEmail],
  ] as const) {
    const { data: allowed, error } = await admin.rpc("consume_rate_limit", {
      p_key: key,
      p_max: limit.max,
      p_window_seconds: limit.windowSeconds,
    });
    if (error) throw error;
    if (!allowed) return { ok: false, reason: "rate_limited" };
  }

  const startsAt = new Date(input.startsAt);
  const slots = await getAvailability(
    {
      serviceId: input.serviceId,
      staffId: input.staffId === "any" ? null : input.staffId,
      date: zonedDate(startsAt, getSalonTimeZone()),
    },
    now,
  );
  const slot = slots.find((s) => new Date(s.start).getTime() === startsAt.getTime());
  if (!slot) return { ok: false, reason: "slot_unavailable" };

  for (const staffId of slot.staffIds) {
    const { data, error } = await admin
      .from("bookings")
      .insert({
        service_id: input.serviceId,
        staff_id: staffId,
        customer_id: context.customerId,
        customer_name: input.customerName,
        customer_email: input.customerEmail,
        customer_phone: input.customerPhone,
        starts_at: slot.start,
        ends_at: slot.end,
      })
      .select("id")
      .single();

    if (!error) return { ok: true, bookingId: data.id };
    if (error.code !== EXCLUSION_VIOLATION) throw error;
  }

  return { ok: false, reason: "slot_unavailable" };
}

export type BookingSummary = {
  id: string;
  status: string;
  startsAt: string;
  endsAt: string;
  serviceName: string;
  priceCents: number;
  staffName: string;
};

/**
 * Non-personal details of a booking for the confirmation page (no name, email or phone).
 * Secret-key client: guests cannot read bookings through RLS, and the booking id (a random UUID
 * known only to the person who just booked) acts as the reference.
 */
export async function getBookingSummary(bookingId: string): Promise<BookingSummary | null> {
  const { data, error } = await createAdminClient()
    .from("bookings")
    .select("id, status, starts_at, ends_at, services(name, price_cents), staff(name)")
    .eq("id", bookingId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  return {
    id: data.id,
    status: data.status,
    startsAt: data.starts_at,
    endsAt: data.ends_at,
    serviceName: data.services.name,
    priceCents: data.services.price_cents,
    staffName: data.staff.name,
  };
}
