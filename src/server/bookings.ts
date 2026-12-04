import "server-only";

import { createHash } from "node:crypto";

import { defaultLocale, isLocale, localized, type Locale } from "@/i18n/config";
import { bookingRules } from "@/lib/booking-rules";
import {
  bookingCancelledEmail,
  bookingConfirmationEmail,
  bookingRescheduledEmail,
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
import { notifyTelegram } from "@/server/telegram/notify";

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
  context: {
    /** Rate-limit bucket: the client IP, or e.g. "telegram:<chat id>" for the bot. */
    clientIp: string;
    customerId: string | null;
    /** Bookings made in the Telegram bot get notifications in that chat. */
    telegramChatId?: number;
    /** Language of the emails and messages about this booking. */
    locale?: Locale;
  },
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
        telegram_chat_id: context.telegramChatId ?? null,
        locale: context.locale ?? defaultLocale,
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
  serviceId: string;
  staffId: string;
  status: string;
  startsAt: string;
  endsAt: string;
  serviceName: string;
  priceCents: number;
  staffName: string;
  payment: PaymentState;
  /** How many times the customer has moved this booking. */
  rescheduleCount: number;
  /** Notifications also go to a Telegram chat. */
  telegramLinked: boolean;
};

const summarySelect =
  "id, service_id, staff_id, status, starts_at, ends_at, reschedule_count, telegram_chat_id, services(name, name_uk, price_cents), staff(name), payments(status)";

/**
 * Non-personal details of a booking for the confirmation page (no name, email or phone).
 * Secret-key client: guests cannot read bookings through RLS, and the booking id (a random UUID
 * known only to the person who just booked) acts as the reference.
 */
export async function getBookingSummary(
  bookingId: string,
  locale: Locale = defaultLocale,
): Promise<BookingSummary | null> {
  const { data, error } = await createAdminClient()
    .from("bookings")
    .select(summarySelect)
    .eq("id", bookingId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return toSummary(data, locale);
}

export const emailSelect =
  "id, service_id, staff_id, reschedule_count, status, customer_id, customer_name, customer_email, telegram_chat_id, locale, starts_at, ends_at, services(name, name_uk, price_cents), staff(name), payments(status)";

export type EmailRow = {
  id: string;
  customer_name: string;
  customer_email: string;
  telegram_chat_id: number | null;
  /** Language the booking was made in ("en" / "uk"). */
  locale: string;
  starts_at: string;
  ends_at: string;
  services: { name: string; name_uk: string | null; price_cents: number };
  staff: { name: string };
};

/** The language to write to the customer in about this booking. */
export function bookingLocale(row: { locale: string }): Locale {
  return isLocale(row.locale) ? row.locale : defaultLocale;
}

export function emailData(row: EmailRow, cancelToken?: string): BookingEmailData {
  const siteUrl = getSiteUrl();
  const locale = bookingLocale(row);
  return {
    locale,
    customerName: row.customer_name,
    serviceName: localized(locale, row.services.name, row.services.name_uk),
    staffName: row.staff.name,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    priceCents: row.services.price_cents,
    timeZone: getSalonTimeZone(),
    siteUrl: `${siteUrl}/${locale}`,
    manageUrl: cancelToken ? `${siteUrl}/${locale}/manage/${cancelToken}` : undefined,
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

/** Email + Telegram (if linked). The Telegram part never throws. */
async function sendCancellationEmail(row: EmailRow) {
  await Promise.all([
    sendEmail(row.customer_email, bookingCancelledEmail(emailData(row))),
    notifyTelegram(row, "cancelled"),
  ]);
}

export type CancelLinkState =
  | { state: "active"; booking: BookingSummary }
  | { state: "cancelled"; booking: BookingSummary }
  | { state: "expired"; booking: BookingSummary }
  | { state: "invalid" };

function toSummary(
  row: {
    id: string;
    service_id: string;
    staff_id: string;
    reschedule_count: number;
    telegram_chat_id: number | null;
    status: string;
    starts_at: string;
    ends_at: string;
    services: { name: string; name_uk: string | null; price_cents: number };
    staff: { name: string };
    payments: { status: PaymentStatus }[];
  },
  locale: Locale,
): BookingSummary {
  return {
    id: row.id,
    serviceId: row.service_id,
    staffId: row.staff_id,
    rescheduleCount: row.reschedule_count,
    telegramLinked: row.telegram_chat_id !== null,
    status: row.status,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    serviceName: localized(locale, row.services.name, row.services.name_uk),
    priceCents: row.services.price_cents,
    staffName: row.staff.name,
    payment: paymentState(row.payments),
  };
}

/**
 * What a manage link (move or cancel, from the emails) points to. Used tokens are cleared, so a link that was already used
 * shows as "invalid" (it no longer identifies anything) — the page explains both cases.
 * Secret-key client: guests cannot read bookings through RLS; the token is the authorization.
 */
export async function getBookingByCancelToken(
  token: string,
  locale: Locale = defaultLocale,
  now = new Date(),
) {
  const { data, error } = await createAdminClient()
    .from("bookings")
    .select(`${summarySelect}, cancel_token_expires_at`)
    .eq("cancel_token_hash", hashCancelToken(token))
    .maybeSingle();
  if (error) throw error;
  if (!data) return { state: "invalid" } satisfies CancelLinkState;

  const booking = toSummary(data, locale);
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
  return toSummary(data, bookingLocale(data));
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

/** A signed-in customer's own booking (for the account's "Reschedule" page), or null. */
export async function getCustomerBooking(
  bookingId: string,
  customerId: string,
  locale: Locale = defaultLocale,
) {
  // Secret-key client only to read the payment status (customers cannot read payments);
  // the customer_id filter limits it to the customer's own booking.
  const { data, error } = await createAdminClient()
    .from("bookings")
    .select(summarySelect)
    .eq("id", bookingId)
    .eq("customer_id", customerId)
    .maybeSingle();
  if (error) throw error;
  return data ? toSummary(data, locale) : null;
}

/** Who is moving the booking: the holder of the email link, or the signed-in customer. */
export type RescheduleTarget =
  { kind: "token"; token: string } | { kind: "customer"; bookingId: string; customerId: string };

export type RescheduleResult =
  | { ok: true; bookingId: string; manageToken: string; previousStartsAt: string }
  | { ok: false; reason: "not_allowed" | "limit_reached" | "slot_unavailable" };

/**
 * Moves a confirmed, not-yet-started booking to another free time of the same specialist.
 *
 * 1. Find the booking by its email token (hash) or by id + the signed-in customer.
 * 2. Recalculate free times on the server, ignoring the booking's own current time.
 * 3. One UPDATE moves it — but only if it is still confirmed, still at the time we read (nobody
 *    moved it meanwhile) and under the move limit. The exclusion constraint rejects the new time if
 *    it was taken a moment ago (23P01). The same UPDATE issues a new manage token (the old link
 *    stops working) and clears `reminder_sent_at`, so the new day gets its own reminder.
 *
 * Secret-key client: customers and guests have no UPDATE privilege on bookings (by design).
 */
export async function rescheduleBooking(
  target: RescheduleTarget,
  newStartsAt: string,
  now = new Date(),
): Promise<RescheduleResult> {
  const admin = createAdminClient();
  let query = admin
    .from("bookings")
    .select("id, service_id, staff_id, starts_at, reschedule_count")
    .eq("status", "confirmed")
    .gt("starts_at", now.toISOString());
  query =
    target.kind === "token"
      ? query
          .eq("cancel_token_hash", hashCancelToken(target.token))
          .gt("cancel_token_expires_at", now.toISOString())
      : query.eq("id", target.bookingId).eq("customer_id", target.customerId);
  const { data: booking, error } = await query.maybeSingle();
  if (error) throw error;
  if (!booking) return { ok: false, reason: "not_allowed" };
  if (booking.reschedule_count >= bookingRules.maxReschedules) {
    return { ok: false, reason: "limit_reached" };
  }

  const startsAt = new Date(newStartsAt);
  const slots = await getAvailability(
    {
      serviceId: booking.service_id,
      staffId: booking.staff_id,
      date: zonedDate(startsAt, getSalonTimeZone()),
    },
    now,
    { excludeBookingId: booking.id },
  );
  const slot = slots.find((s) => new Date(s.start).getTime() === startsAt.getTime());
  if (!slot || new Date(slot.start).getTime() === new Date(booking.starts_at).getTime()) {
    return { ok: false, reason: "slot_unavailable" };
  }

  const manage = createCancelToken();
  const { data: moved, error: updateError } = await admin
    .from("bookings")
    .update({
      starts_at: slot.start,
      ends_at: slot.end,
      cancel_token_hash: manage.hash,
      cancel_token_expires_at: slot.start,
      reminder_sent_at: null,
      reschedule_count: booking.reschedule_count + 1,
    })
    .eq("id", booking.id)
    .eq("status", "confirmed")
    .eq("starts_at", booking.starts_at)
    .eq("reschedule_count", booking.reschedule_count)
    .select("id")
    .maybeSingle();
  if (updateError?.code === EXCLUSION_VIOLATION) return { ok: false, reason: "slot_unavailable" };
  if (updateError) throw updateError;
  if (!moved) return { ok: false, reason: "not_allowed" };

  return {
    ok: true,
    bookingId: booking.id,
    manageToken: manage.token,
    previousStartsAt: booking.starts_at,
  };
}

/** Emails (and, if linked, sends to Telegram) the new time and the new manage link after a move. */
export async function sendRescheduledEmail(
  bookingId: string,
  manageToken: string,
  previousStartsAt: string,
) {
  const { data, error } = await createAdminClient()
    .from("bookings")
    .select(emailSelect)
    .eq("id", bookingId)
    .single();
  if (error) throw error;
  await Promise.all([
    sendEmail(
      data.customer_email,
      bookingRescheduledEmail(emailData(data, manageToken), previousStartsAt),
    ),
    notifyTelegram(data, "moved", manageToken),
  ]);
}
