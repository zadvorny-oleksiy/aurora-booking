/**
 * Converting a salon's wall-clock time ("2026-03-29 at 09:00 in Europe/Kyiv") to an exact
 * UTC instant, using only the built-in Intl time zone database (no server time zone involved).
 */

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string) {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

/** Offset of `timeZone` from UTC at the given instant, in milliseconds (e.g. +2h for Kyiv in winter). */
export function timeZoneOffsetMs(timeZone: string, instantMs: number) {
  const parts: Record<string, number> = {};
  for (const { type, value } of formatterFor(timeZone).formatToParts(instantMs)) {
    if (type !== "literal") parts[type] = Number(value);
  }
  const wallClockAsUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return wallClockAsUtc - Math.floor(instantMs / 1000) * 1000;
}

/** Parses "YYYY-MM-DD" into its numeric parts. */
export function parseIsoDate(date: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error(`Invalid date: ${date}`);
  const [year, month, day] = match.slice(1).map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    throw new Error(`Invalid date: ${date}`);
  }
  return { year, month, day };
}

/** ISO weekday of a calendar date: 1 = Monday … 7 = Sunday. */
export function isoWeekday(date: string) {
  const { year, month, day } = parseIsoDate(date);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay() || 7;
}

/**
 * Wall-clock time on `date` in `timeZone` → UTC instant.
 *
 * Daylight-saving transitions:
 * - a time that happens twice (clocks go back) resolves to the earlier occurrence;
 * - a time that never happens (clocks go forward) returns `null` with `"reject"`, or is shifted
 *   forward by the length of the gap with `"compatible"` (same rule as JavaScript's Temporal API).
 */
export function zonedTimeToUtc(
  date: string,
  minutesOfDay: number,
  timeZone: string,
  disambiguation: "compatible" | "reject" = "compatible",
): Date | null {
  const { year, month, day } = parseIsoDate(date);
  const naive = Date.UTC(year, month - 1, day, 0, minutesOfDay);

  // Offsets in force half a day before and after cover any transition near this time.
  const offsetBefore = timeZoneOffsetMs(timeZone, naive - 12 * HOUR_MS);
  const offsetAfter = timeZoneOffsetMs(timeZone, naive + 12 * HOUR_MS);

  const valid = [naive - offsetBefore, naive - offsetAfter]
    .filter((candidate) => timeZoneOffsetMs(timeZone, candidate) === naive - candidate)
    .sort((a, b) => a - b);

  if (valid.length > 0) return new Date(valid[0]);
  if (disambiguation === "reject") return null;
  // In a gap: interpret with the offset from before the jump, which lands after it.
  return new Date(naive - offsetBefore);
}

/** Parses Postgres `time` text ("09:00" or "09:00:00") into minutes since midnight. */
export function parseTimeOfDay(time: string) {
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(time);
  if (!match) throw new Error(`Invalid time: ${time}`);
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 24 || minutes > 59 || (hours === 24 && minutes > 0)) {
    throw new Error(`Invalid time: ${time}`);
  }
  return hours * 60 + minutes;
}

/** Calendar day ("YYYY-MM-DD") of an instant as seen in `timeZone`. */
export function zonedDate(instant: Date, timeZone: string) {
  const parts: Record<string, string> = {};
  for (const { type, value } of new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant)) {
    parts[type] = value;
  }
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** Adds whole calendar days to a "YYYY-MM-DD" date. */
export function addDays(date: string, days: number) {
  const { year, month, day } = parseIsoDate(date);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}
