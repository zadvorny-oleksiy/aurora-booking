import "server-only";

import { io } from "next/cache";

import { BookingDetails } from "@/components/booking-details";
import { bookableDate, DateNav } from "@/components/date-nav";
import { getSalonTimeZone } from "@/lib/env";
import { formatDate, formatTime } from "@/lib/format";
import { zonedDate } from "@/lib/zoned-time";
import { getAvailability } from "@/server/availability";
import type { BookingSummary } from "@/server/bookings";

import { RescheduleForm, type RescheduleState } from "./reschedule-form";

/**
 * "Pick a new time" for an existing booking: same service, same specialist. The booking's own
 * current time is not counted as busy, so it can move by as little as one slot.
 */
export async function RescheduleView({
  booking,
  requestedDate,
  href,
  action,
  hidden,
}: {
  booking: BookingSummary;
  requestedDate: string | undefined;
  href: (date: string) => string;
  action: (prev: RescheduleState, formData: FormData) => Promise<RescheduleState>;
  hidden: Record<string, string>;
}) {
  await io(); // "today" and the free times depend on the current time
  const timeZone = getSalonTimeZone();
  const today = zonedDate(new Date(), timeZone);
  const current = zonedDate(new Date(booking.startsAt), timeZone);
  const { date, lastDay } = bookableDate(requestedDate ?? current, today);

  const slots = await getAvailability(
    { serviceId: booking.serviceId, staffId: booking.staffId, date },
    undefined,
    { excludeBookingId: booking.id },
  );

  return (
    <div className="grid gap-6">
      <section className="grid gap-3" aria-labelledby="current-title">
        <h2 id="current-title" className="text-xl font-semibold">
          Current booking
        </h2>
        <BookingDetails booking={booking} timeZone={timeZone} />
      </section>

      <section className="grid gap-6" aria-labelledby="new-time-title">
        <div className="grid gap-1">
          <h2 id="new-time-title" className="text-xl font-semibold">
            Choose a new time
          </h2>
          <p className="text-muted-foreground">
            With {booking.staffName}. Times are shown in the salon&apos;s time zone ({timeZone}).
          </p>
        </div>
        <DateNav today={today} lastDay={lastDay} date={date} href={href} />
        <RescheduleForm
          key={date}
          action={action}
          hidden={hidden}
          dateLabel={formatDate(date)}
          slots={slots
            // Offering the current time as a "new" time would be confusing.
            .filter((slot) => slot.start !== new Date(booking.startsAt).toISOString())
            .map((slot) => ({
              start: slot.start,
              label: formatTime(slot.start, timeZone),
              staffNames: [],
            }))}
        />
      </section>
    </div>
  );
}
