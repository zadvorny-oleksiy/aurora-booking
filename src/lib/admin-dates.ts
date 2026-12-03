import { addDays, isoWeekday, zonedTimeToUtc } from "@/lib/zoned-time";

/** Monday of the week that contains `date` ("YYYY-MM-DD"). */
export function weekStart(date: string) {
  return addDays(date, 1 - isoWeekday(date));
}

/** UTC instants of the start of `from` and the start of the day after `to` (salon time). */
export function dayRangeUtc(from: string, to: string, timeZone: string) {
  return {
    start: zonedTimeToUtc(from, 0, timeZone)!.toISOString(),
    end: zonedTimeToUtc(addDays(to, 1), 0, timeZone)!.toISOString(),
  };
}
