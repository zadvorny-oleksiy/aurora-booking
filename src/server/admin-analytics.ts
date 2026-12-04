import "server-only";

import { localized, type Locale } from "@/i18n/config";

import { dayRangeUtc } from "@/lib/admin-dates";
import type { AnalyticsBooking, Period, TimeOffRow, WorkingHoursRow } from "@/lib/analytics";
import type { AdminContext } from "@/server/admin";

const PAGE = 1000; // PostgREST returns at most 1 000 rows per request

/**
 * Everything the analytics page needs, read as the signed-in admin (RLS: admins and the demo admin
 * may read all bookings). Bookings cover the current AND the previous period, for the comparison.
 */
export async function loadAnalyticsData(
  { supabase }: AdminContext,
  range: { previous: Period; current: Period },
  timeZone: string,
  locale: Locale,
) {
  const { start, end } = dayRangeUtc(range.previous.from, range.current.to, timeZone);

  const bookings: AnalyticsBooking[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await supabase
      .from("bookings")
      .select("starts_at, ends_at, status, staff_id, services(name, name_uk, price_cents)")
      .gte("starts_at", start)
      .lt("starts_at", end)
      .order("starts_at")
      .order("id")
      .range(offset, offset + PAGE - 1);
    if (error) throw error;
    bookings.push(
      ...data.map((b) => ({
        startsAt: b.starts_at,
        endsAt: b.ends_at,
        status: b.status,
        staffId: b.staff_id,
        serviceName: localized(locale, b.services.name, b.services.name_uk),
        priceCents: b.services.price_cents,
      })),
    );
    if (data.length < PAGE) break;
  }

  const [staff, hours, timeOff] = await Promise.all([
    supabase.from("staff").select("id, name").order("name"),
    supabase.from("working_hours").select("staff_id, weekday, start_time, end_time"),
    supabase
      .from("time_off")
      .select("staff_id, starts_at, ends_at")
      .lt("starts_at", end)
      .gt("ends_at", start),
  ]);
  if (staff.error) throw staff.error;
  if (hours.error) throw hours.error;
  if (timeOff.error) throw timeOff.error;

  return {
    bookings,
    staff: staff.data,
    hours: hours.data.map((h): WorkingHoursRow => ({
      staffId: h.staff_id,
      weekday: h.weekday,
      startTime: h.start_time,
      endTime: h.end_time,
    })),
    timeOff: timeOff.data.map((t): TimeOffRow => ({
      staffId: t.staff_id,
      startsAt: t.starts_at,
      endsAt: t.ends_at,
    })),
  };
}
