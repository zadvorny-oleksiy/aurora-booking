import "server-only";

import { bookingRules } from "@/lib/booking-rules";
import { getSalonTimeZone } from "@/lib/env";
import { getAvailableSlots, mergeStaffSlots, type AvailableSlot, type Slot } from "@/lib/slots";
import { availabilityQuerySchema, type AvailabilityQuery } from "@/lib/validation/availability";
import { zonedTimeToUtc } from "@/lib/zoned-time";
import { createPublicClient } from "@/server/supabase-public";

const DAY_MIN = 24 * 60;

/**
 * Free slots for a service on one day, for one staff member or for "any staff member".
 * Loads the schedule from the database and hands the calculation to the pure `getAvailableSlots`.
 * Runs as a guest (publishable key + RLS): free slots are the same for everyone. Busy times come
 * from `get_busy_intervals`, which exposes time ranges only. Returns an empty list for unknown or
 * inactive services/staff.
 *
 * `excludeBookingId`: when a booking is being moved, its own time does not count as busy.
 */
export async function getAvailability(
  input: AvailabilityQuery,
  now = new Date(),
  options: { excludeBookingId?: string } = {},
): Promise<AvailableSlot[]> {
  const { serviceId, staffId, date } = availabilityQuerySchema.parse(input);
  const timeZone = getSalonTimeZone();

  const dayStart = zonedTimeToUtc(date, 0, timeZone)!;
  const dayEnd = zonedTimeToUtc(date, DAY_MIN, timeZone)!;
  const lastBookableMs = now.getTime() + bookingRules.maxDaysAhead * DAY_MIN * 60_000;
  if (dayEnd <= now || dayStart.getTime() > lastBookableMs) return [];

  const supabase = createPublicClient();

  // RLS returns only active services and active staff to guests and customers.
  const { data: service, error: serviceError } = await supabase
    .from("services")
    .select("duration_min, staff_services(staff_id, staff(id))")
    .eq("id", serviceId)
    .maybeSingle();
  if (serviceError) throw serviceError;
  if (!service) return [];

  const staffIds = service.staff_services
    .filter((link) => link.staff !== null)
    .map((link) => link.staff_id)
    .filter((id) => staffId === null || id === staffId);
  if (staffIds.length === 0) return [];

  const [hoursResult, busyResult] = await Promise.all([
    supabase
      .from("working_hours")
      .select("staff_id, weekday, start_time, end_time")
      .in("staff_id", staffIds),
    supabase.rpc("get_busy_intervals", {
      p_staff_ids: staffIds,
      p_from: dayStart.toISOString(),
      p_to: dayEnd.toISOString(),
      p_exclude_booking_id: options.excludeBookingId,
    }),
  ]);
  if (hoursResult.error) throw hoursResult.error;
  if (busyResult.error) throw busyResult.error;

  const slotsByStaff: Record<string, Slot[]> = {};
  for (const id of staffIds) {
    slotsByStaff[id] = getAvailableSlots({
      date,
      timeZone,
      durationMin: service.duration_min,
      stepMin: bookingRules.slotStepMin,
      minNoticeMin: bookingRules.minNoticeMin,
      now,
      workingHours: hoursResult.data
        .filter((row) => row.staff_id === id)
        .map((row) => ({ weekday: row.weekday, startTime: row.start_time, endTime: row.end_time })),
      busy: busyResult.data
        .filter((row) => row.staff_id === id)
        .map((row) => ({ start: new Date(row.starts_at), end: new Date(row.ends_at) })),
    });
  }

  return mergeStaffSlots(slotsByStaff);
}
