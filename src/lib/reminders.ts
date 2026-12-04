import { dayRangeUtc } from "@/lib/admin-dates";
import { addDays, zonedDate } from "@/lib/zoned-time";

/**
 * Which appointments the daily reminder job covers: everything that starts "tomorrow" in the
 * salon's time zone, as a UTC range [start, end). Computed from the salon's calendar, not by adding
 * 24 hours, so the night the clocks change still covers exactly one local day (23 or 25 hours).
 */
export function reminderWindow(now: Date, timeZone: string) {
  const date = addDays(zonedDate(now, timeZone), 1);
  return { date, ...dayRangeUtc(date, date, timeZone) };
}
