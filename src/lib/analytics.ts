import { weekStart } from "@/lib/admin-dates";
import type { Enums } from "@/lib/supabase/database.types";
import {
  addDays,
  isoWeekday,
  parseTimeOfDay,
  timeZoneOffsetMs,
  zonedDate,
  zonedTimeToUtc,
} from "@/lib/zoned-time";

/**
 * Numbers for the admin analytics page. Pure functions over plain rows, so every figure on the page
 * can be unit-tested — including the ones that depend on the salon's time zone.
 *
 * Definitions (also shown on the page):
 * - Revenue: the price of COMPLETED bookings (what the salon actually earned).
 * - Bookings: everything except cancelled.
 * - Cancellation rate: cancelled ÷ all bookings in the period.
 * - No-show rate: no-shows ÷ bookings that were due (not cancelled).
 * - Utilisation: booked minutes ÷ working minutes (working hours minus time off).
 */

export type AnalyticsBooking = {
  startsAt: string;
  endsAt: string;
  status: Enums<"booking_status">;
  priceCents: number;
  serviceName: string;
  staffId: string;
};

export type Period = { from: string; to: string; days: number };

export const PERIOD_OPTIONS = [7, 30, 90] as const;
export type PeriodDays = (typeof PERIOD_OPTIONS)[number];

/** The last `days` salon-calendar days up to and including today, and the same span before it. */
export function periodsFor(days: PeriodDays, today: string) {
  const current: Period = { from: addDays(today, -(days - 1)), to: today, days };
  const previous: Period = {
    from: addDays(current.from, -days),
    to: addDays(current.from, -1),
    days,
  };
  return { current, previous };
}

const localDate = (iso: string, timeZone: string) => zonedDate(new Date(iso), timeZone);

export function inPeriod(bookings: AnalyticsBooking[], period: Period, timeZone: string) {
  return bookings.filter((b) => {
    const day = localDate(b.startsAt, timeZone);
    return day >= period.from && day <= period.to;
  });
}

export function summarize(bookings: AnalyticsBooking[]) {
  const total = bookings.length;
  const cancelled = bookings.filter((b) => b.status === "cancelled").length;
  const noShows = bookings.filter((b) => b.status === "no_show").length;
  const active = total - cancelled;
  return {
    revenueCents: bookings
      .filter((b) => b.status === "completed")
      .reduce((sum, b) => sum + b.priceCents, 0),
    bookings: active,
    cancellationRate: total === 0 ? 0 : cancelled / total,
    noShowRate: active === 0 ? 0 : noShows / active,
  };
}

export type RevenueBucket = { start: string; end: string; revenueCents: number; completed: number };

/** Revenue per day for short periods (≤ 14 days), per week (Monday–Sunday) for longer ones. */
export function revenueBuckets(
  bookings: AnalyticsBooking[],
  period: Period,
  timeZone: string,
): { unit: "day" | "week"; buckets: RevenueBucket[] } {
  const unit = period.days <= 14 ? "day" : "week";
  const buckets: RevenueBucket[] = [];
  for (
    let start = unit === "day" ? period.from : weekStart(period.from);
    start <= period.to;
    start = addDays(start, unit === "day" ? 1 : 7)
  ) {
    const end = unit === "day" ? start : addDays(start, 6);
    buckets.push({
      // A partial first or last week is clipped to the period.
      start: start < period.from ? period.from : start,
      end: end > period.to ? period.to : end,
      revenueCents: 0,
      completed: 0,
    });
  }
  for (const b of bookings) {
    if (b.status !== "completed") continue;
    const day = localDate(b.startsAt, timeZone);
    const bucket = buckets.find((x) => day >= x.start && day <= x.end);
    if (!bucket) continue;
    bucket.revenueCents += b.priceCents;
    bucket.completed += 1;
  }
  return { unit, buckets };
}

/** Services ranked by how often they were booked (cancelled bookings do not count). */
export function serviceRanking(bookings: AnalyticsBooking[]) {
  const byName = new Map<string, { serviceName: string; count: number }>();
  for (const b of bookings) {
    if (b.status === "cancelled") continue;
    const entry = byName.get(b.serviceName) ?? { serviceName: b.serviceName, count: 0 };
    entry.count += 1;
    byName.set(b.serviceName, entry);
  }
  return [...byName.values()].sort(
    (a, b) => b.count - a.count || a.serviceName.localeCompare(b.serviceName),
  );
}

/**
 * Busiest times: bookings that START in each weekday × hour cell, in salon time.
 * Returns the hour range that has any data, so the grid is not padded with empty night hours.
 */
export function busyHeatmap(bookings: AnalyticsBooking[], timeZone: string) {
  const counts = new Map<string, number>();
  let minHour = 24;
  let maxHour = -1;
  for (const b of bookings) {
    if (b.status === "cancelled") continue;
    const ms = Date.parse(b.startsAt);
    const local = new Date(ms + timeZoneOffsetMs(timeZone, ms));
    const weekday = local.getUTCDay() || 7;
    const hour = local.getUTCHours();
    minHour = Math.min(minHour, hour);
    maxHour = Math.max(maxHour, hour);
    counts.set(`${weekday}:${hour}`, (counts.get(`${weekday}:${hour}`) ?? 0) + 1);
  }
  const hours =
    maxHour < 0 ? [] : Array.from({ length: maxHour - minHour + 1 }, (_, i) => minHour + i);
  const cells = [1, 2, 3, 4, 5, 6, 7].map((weekday) =>
    hours.map((hour) => ({ weekday, hour, count: counts.get(`${weekday}:${hour}`) ?? 0 })),
  );
  const max = Math.max(0, ...counts.values());
  return { hours, cells, max };
}

export type WorkingHoursRow = {
  staffId: string;
  weekday: number;
  startTime: string;
  endTime: string;
};
export type TimeOffRow = { staffId: string; startsAt: string; endsAt: string };

/** Booked minutes ÷ working minutes per specialist over the period. */
export function utilisation(
  bookings: AnalyticsBooking[],
  staff: { id: string; name: string }[],
  hours: WorkingHoursRow[],
  timeOff: TimeOffRow[],
  period: Period,
  timeZone: string,
) {
  return staff.map((member) => {
    let workingMs = 0;
    for (let day = period.from; day <= period.to; day = addDays(day, 1)) {
      for (const h of hours) {
        if (h.staffId !== member.id || h.weekday !== isoWeekday(day)) continue;
        const start = zonedTimeToUtc(day, parseTimeOfDay(h.startTime), timeZone)!.getTime();
        const end = zonedTimeToUtc(day, parseTimeOfDay(h.endTime), timeZone)!.getTime();
        const off = timeOff
          .filter((t) => t.staffId === member.id)
          .reduce(
            (sum, t) =>
              sum +
              Math.max(
                0,
                Math.min(end, Date.parse(t.endsAt)) - Math.max(start, Date.parse(t.startsAt)),
              ),
            0,
          );
        workingMs += Math.max(0, end - start - off);
      }
    }
    const bookedMs = bookings
      .filter((b) => b.staffId === member.id && b.status !== "cancelled")
      .reduce((sum, b) => sum + (Date.parse(b.endsAt) - Date.parse(b.startsAt)), 0);
    return {
      staffId: member.id,
      name: member.name,
      bookedMin: Math.round(bookedMs / 60_000),
      workingMin: Math.round(workingMs / 60_000),
      ratio: workingMs === 0 ? 0 : Math.min(1, bookedMs / workingMs),
    };
  });
}

/** Relative change, or null when there is nothing to compare with. */
export function change(current: number, previous: number) {
  return previous === 0 ? null : (current - previous) / previous;
}
