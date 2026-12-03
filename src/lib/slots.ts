import { isoWeekday, parseTimeOfDay, zonedTimeToUtc } from "@/lib/zoned-time";

const MINUTE_MS = 60_000;

/** One row of a staff member's weekly schedule, in the salon's local time. */
export type WorkingHours = {
  /** ISO weekday: 1 = Monday … 7 = Sunday. */
  weekday: number;
  /** "HH:MM" or "HH:MM:SS" (Postgres `time`). */
  startTime: string;
  endTime: string;
};

/** A half-open time range [start, end). */
export type Interval = { start: Date; end: Date };

export type Slot = Interval;

export type SlotQuery = {
  /** Calendar day in the salon's time zone, "YYYY-MM-DD". */
  date: string;
  /** IANA time zone of the salon, e.g. "Europe/Kyiv". */
  timeZone: string;
  /** Length of the service in minutes. */
  durationMin: number;
  /** Distance between offered start times, in minutes. */
  stepMin: number;
  /** The staff member's weekly schedule (all weekdays; other days are ignored). */
  workingHours: WorkingHours[];
  /** Times the staff member is not available: existing bookings and time off. */
  busy: Interval[];
  /** Current time. Slots starting before `now + minNoticeMin` are not offered. */
  now: Date;
  /** Minimum notice before an appointment, in minutes. Defaults to 0. */
  minNoticeMin?: number;
};

/**
 * Free appointment slots for ONE staff member on ONE day.
 *
 * A slot is offered when it:
 * - starts on the step grid of a working-hours row (09:00, 09:15, …) in local time,
 * - fits completely inside that row (so it never runs into a break or past closing time),
 * - does not overlap any busy interval,
 * - starts no earlier than `now + minNoticeMin`.
 *
 * Pure function: no I/O, no clock, no server time zone. Results are sorted and in UTC.
 */
export function getAvailableSlots(query: SlotQuery): Slot[] {
  const { date, timeZone, durationMin, stepMin, workingHours, busy, now } = query;
  if (!Number.isInteger(durationMin) || durationMin <= 0) {
    throw new Error("durationMin must be a positive integer");
  }
  if (!Number.isInteger(stepMin) || stepMin <= 0) {
    throw new Error("stepMin must be a positive integer");
  }

  const weekday = isoWeekday(date);
  const earliestStart = now.getTime() + (query.minNoticeMin ?? 0) * MINUTE_MS;
  const durationMs = durationMin * MINUTE_MS;
  const slots: Slot[] = [];

  for (const row of workingHours) {
    if (row.weekday !== weekday) continue;
    const rowStartMin = parseTimeOfDay(row.startTime);
    const rowEndMin = parseTimeOfDay(row.endTime);
    const rowEnd = zonedTimeToUtc(date, rowEndMin, timeZone)!.getTime();

    for (let minute = rowStartMin; minute < rowEndMin; minute += stepMin) {
      // A local time skipped by a daylight-saving jump is not a real time: no slot.
      const start = zonedTimeToUtc(date, minute, timeZone, "reject")?.getTime();
      if (start === undefined) continue;
      const end = start + durationMs;
      if (end > rowEnd) break;
      if (start < earliestStart) continue;
      if (busy.some((b) => start < b.end.getTime() && b.start.getTime() < end)) continue;
      slots.push({ start: new Date(start), end: new Date(end) });
    }
  }

  return slots.sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** A free start time, serializable (ISO strings), with the staff members who can take it. */
export type AvailableSlot = { start: string; end: string; staffIds: string[] };

/**
 * Combines per-staff slots into one list for the "any staff member" option: each start time
 * appears once, together with everyone who is free then. Sorted by time; staff ids keep the
 * order of `slotsByStaff`.
 */
export function mergeStaffSlots(slotsByStaff: Record<string, Slot[]>): AvailableSlot[] {
  const byStart = new Map<number, AvailableSlot>();

  for (const [staffId, slots] of Object.entries(slotsByStaff)) {
    for (const { start, end } of slots) {
      const key = start.getTime();
      const existing = byStart.get(key);
      if (existing) existing.staffIds.push(staffId);
      else
        byStart.set(key, {
          start: start.toISOString(),
          end: end.toISOString(),
          staffIds: [staffId],
        });
    }
  }

  return [...byStart.entries()].sort(([a], [b]) => a - b).map(([, slot]) => slot);
}
