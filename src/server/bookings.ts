import "server-only";

import { createHash } from "node:crypto";

import { bookingRules } from "@/lib/booking-rules";
import {
  bookingCancelledEmail,
  bookingConfirmationEmail,
  type BookingEmailData,
} from "@/lib/email-templates";
import { getSalonTimeZone, getSiteUrl } from "@/lib/env";
import { paymentState, type PaymentState, type PaymentStatus } from "@/lib/payment-state";
import type { CreateBookingInput } from "@/lib/validation/booking";
import { zonedDate } from "@/lib/zoned-time";
import { getAvailability } from "@/server/availability";
import { createCancelToken, hashCancelToken } from "@/server/cancel-tokens";
import { sendEmail } from "@/server/email";
import { createAdminClient } from "@/server/supabase-admin";

export type CreateBookingResult =
  | { ok: true; bookingId: string; cancelToken: string }
  | { ok: false; reason: "rate_limited" | "slot_unavailable" };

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

  // The cancellation link works until the appointment starts.
  const cancel = createCancelToken();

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
        cancel_token_hash: cancel.hash,
        cancel_token_expires_at: slot.start,
      })
      .select("id")
      .single();

    if (!error) return { ok: true, bookingId: data.id, cancelToken: cancel.token };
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
  payment: PaymentState;
};

/**
 * Non-personal details of a booking for the confirmation page (no name, email or phone).
 * Secret-key client: guests cannot read bookings through RLS, and the booking id (a random UUID
 * known only to the person who just booked) acts as the reference.
 */
export async function getBookingSummary(bookingId: string): Promise<BookingSummary | null> {
  const { data, error } = await createAdminClient()
    .from("bookings")
    .select(
      "id, status, starts_at, ends_at, services(name, price_cents), staff(name), payments(status)",
    )
    .eq("id", bookingId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return toSummary(data);
}

export const emailSelect =
  "id, status, customer_name, customer_email, starts_at, ends_at, services(name, price_cents), staff(name), payments(status)";

export type EmailRow = {
  customer_name: string;
  customer_email: string;
  starts_at: string;
  ends_at: string;
  services: { name: string; price_cents: number };
  staff: { name: string };
};

export function emailData(row: EmailRow, cancelToken?: string): BookingEmailData {
  const siteUrl = getSiteUrl();
  return {
    customerName: row.customer_name,
    serviceName: row.services.name,
    staffName: row.staff.name,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    priceCents: row.services.price_cents,
    timeZone: getSalonTimeZone(),
    siteUrl,
    cancelUrl: cancelToken ? `${siteUrl}/cancel/${cancelToken}` : undefined,
  };
}

/**
 * Emails the booking details and the one-time cancellation link to the customer.
 * Secret-key client: the token exists only in memory right after booking; the email address is
 * read from the booking itself, never from the request.
 */
export async function sendBookingConfirmation(bookingId: string, cancelToken: string) {
  const { data, error } = await createAdminClient()
    .from("bookings")
    .select(emailSelect)
    .eq("id", bookingId)
    .single();
  if (error) throw error;
  await sendEmail(data.customer_email, bookingConfirmationEmail(emailData(data, cancelToken)));
}

async function sendCancellationEmail(row: EmailRow) {
  await sendEmail(row.customer_email, bookingCancelledEmail(emailData(row)));
}

export type CancelLinkState =
  | { state: "active"; booking: BookingSummary }
  | { state: "cancelled"; booking: BookingSummary }
  | { state: "expired"; booking: BookingSummary }
  | { state: "invalid" };

function toSummary(row: {
  id: string;
  status: string;
  starts_at: string;
  ends_at: string;
  services: { name: string; price_cents: number };
  staff: { name: string };
  payments: { status: PaymentStatus }[];
}): BookingSummary {
  return {
    id: row.id,
    status: row.status,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    serviceName: row.services.name,
    priceCents: row.services.price_cents,
    staffName: row.staff.name,
    payment: paymentState(row.payments),
  };
}

/**
 * What a cancellation link points to. Used tokens are cleared, so a link that was already used
 * shows as "invalid" (it no longer identifies anything) — the page explains both cases.
 * Secret-key client: guests cannot read bookings through RLS; the token is the authorization.
 */
export async function getBookingByCancelToken(token: string, now = new Date()) {
  const { data, error } = await createAdminClient()
    .from("bookings")
    .select(
      "id, status, starts_at, ends_at, cancel_token_expires_at, services(name, price_cents), staff(name), payments(status)",
    )
    .eq("cancel_token_hash", hashCancelToken(token))
    .maybeSingle();
  if (error) throw error;
  if (!data) return { state: "invalid" } satisfies CancelLinkState;

  const booking = toSummary(data);
  if (data.status === "cancelled") return { state: "cancelled", booking } satisfies CancelLinkState;
  const expired =
    data.status !== "confirmed" ||
    !data.cancel_token_expires_at ||
    new Date(data.cancel_token_expires_at) <= now;
  return { state: expired ? "expired" : "active", booking } satisfies CancelLinkState;
}

/**
 * Cancels a booking with its email token. One atomic UPDATE checks everything at once — token,
 * status and expiry — and clears the token, so the link works exactly once even if clicked twice
 * at the same moment. Returns the cancelled booking, or null if the link is not (or no longer) valid.
 */
export async function cancelBookingByToken(token: string) {
  const { data, error } = await createAdminClient()
    .from("bookings")
    .update({
      status: "cancelled",
      cancelled_at: new Date().toISOString(),
      cancel_token_hash: null,
    })
    .eq("cancel_token_hash", hashCancelToken(token))
    .eq("status", "confirmed")
    .gt("cancel_token_expires_at", new Date().toISOString())
    .select(emailSelect)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  await sendCancellationEmail(data).catch((e) => console.error("[email] cancellation:", e));
  return toSummary(data);
}

/**
 * Cancels a signed-in customer's own upcoming booking from their account page.
 * Customers have no UPDATE privilege on bookings (by design), so the secret-key client is used —
 * but the WHERE clause pins the booking to this customer, so nobody can cancel someone else's.
 */
export async function cancelCustomerBooking(bookingId: string, customerId: string) {
  const now = new Date().toISOString();
  const { data, error } = await createAdminClient()
    .from("bookings")
    .update({ status: "cancelled", cancelled_at: now, cancel_token_hash: null })
    .eq("id", bookingId)
    .eq("customer_id", customerId)
    .eq("status", "confirmed")
    .gt("starts_at", now)
    .select(emailSelect)
    .maybeSingle();
  if (error) throw error;
  if (!data) return false;

  await sendCancellationEmail(data).catch((e) => console.error("[email] cancellation:", e));
  return true;
}
