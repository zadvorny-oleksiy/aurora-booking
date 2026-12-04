import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { localized, type Locale } from "@/i18n/config";
import { bookingRules } from "@/lib/booking-rules";
import type { Database } from "@/lib/supabase/database.types";

/** A booking as the API returns it to its owner. */
export type ApiBooking = {
  id: string;
  status: string;
  startsAt: string;
  endsAt: string;
  serviceId: string;
  serviceName: string;
  priceCents: number;
  staffId: string;
  staffName: string;
  rescheduleCount: number;
  /** Decided on the server, so the app never re-implements the rules. */
  canCancel: boolean;
  canReschedule: boolean;
};

const bookingSelect =
  "id, status, starts_at, ends_at, service_id, staff_id, reschedule_count, services(name, name_uk, price_cents), staff(name)";

type BookingRow = {
  id: string;
  status: string;
  starts_at: string;
  ends_at: string;
  service_id: string;
  staff_id: string;
  reschedule_count: number;
  services: { name: string; name_uk: string | null; price_cents: number } | null;
  staff: { name: string } | null;
};

export function toApiBooking(row: BookingRow, locale: Locale, now = new Date()): ApiBooking {
  const upcoming = row.status === "confirmed" && new Date(row.starts_at) > now;
  return {
    id: row.id,
    status: row.status,
    // One time format across the API (same as free slots): ISO 8601 in UTC with "Z".
    startsAt: new Date(row.starts_at).toISOString(),
    endsAt: new Date(row.ends_at).toISOString(),
    serviceId: row.service_id,
    // Joined rows can be hidden by RLS (e.g. a service that is no longer offered).
    serviceName: row.services ? localized(locale, row.services.name, row.services.name_uk) : "—",
    priceCents: row.services?.price_cents ?? 0,
    staffId: row.staff_id,
    staffName: row.staff?.name ?? "—",
    rescheduleCount: row.reschedule_count,
    canCancel: upcoming,
    canReschedule: upcoming && row.reschedule_count < bookingRules.maxReschedules,
  };
}

/**
 * The signed-in user's bookings, newest first. `supabase` acts as the user, so Row Level Security
 * returns only their own rows; the customer_id filter just makes the intent explicit.
 */
export async function listMyBookings(
  supabase: SupabaseClient<Database>,
  userId: string,
  locale: Locale,
): Promise<ApiBooking[]> {
  const { data, error } = await supabase
    .from("bookings")
    .select(bookingSelect)
    .eq("customer_id", userId)
    .order("starts_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  const now = new Date();
  return data.map((row) => toApiBooking(row, locale, now));
}

/** One of the signed-in user's bookings, or null if it does not exist or belongs to someone else. */
export async function getMyBooking(
  supabase: SupabaseClient<Database>,
  userId: string,
  bookingId: string,
  locale: Locale,
): Promise<ApiBooking | null> {
  const { data, error } = await supabase
    .from("bookings")
    .select(bookingSelect)
    .eq("id", bookingId)
    .eq("customer_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data ? toApiBooking(data, locale) : null;
}
