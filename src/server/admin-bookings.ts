import "server-only";

import type { AdminContext } from "@/server/admin";

export const adminBookingSelect =
  "id, status, starts_at, ends_at, customer_name, staff_id, services(name, name_uk), staff(name)";

/** Bookings that start inside [startIso, endIso), for the admin calendar and dashboard. */
export async function listBookings(
  { supabase }: AdminContext,
  range: { start: string; end: string },
  options: { staffId?: string; includeCancelled?: boolean } = {},
) {
  let query = supabase
    .from("bookings")
    .select(adminBookingSelect)
    .gte("starts_at", range.start)
    .lt("starts_at", range.end)
    .order("starts_at");
  if (options.staffId) query = query.eq("staff_id", options.staffId);
  if (!options.includeCancelled) query = query.neq("status", "cancelled");

  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export type AdminBooking = Awaited<ReturnType<typeof listBookings>>[number];
