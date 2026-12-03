import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { paymentLabel } from "@/lib/payment-state";
import { zonedDate } from "@/lib/zoned-time";
import type { BookingSummary } from "@/server/bookings";

/** Service, specialist, date, time and price of a booking (no personal data). */
export function BookingDetails({
  booking,
  timeZone,
}: {
  booking: BookingSummary;
  timeZone: string;
}) {
  return (
    <dl className="grid gap-4 rounded-lg border p-6 sm:grid-cols-[8rem_1fr]">
      <dt className="text-sm text-muted-foreground">Service</dt>
      <dd>{booking.serviceName}</dd>
      <dt className="text-sm text-muted-foreground">Specialist</dt>
      <dd>{booking.staffName}</dd>
      <dt className="text-sm text-muted-foreground">Date</dt>
      <dd>{formatDate(zonedDate(new Date(booking.startsAt), timeZone))}</dd>
      <dt className="text-sm text-muted-foreground">Time</dt>
      <dd className="tabular-nums">
        {formatTime(booking.startsAt, timeZone)}–{formatTime(booking.endsAt, timeZone)}
      </dd>
      <dt className="text-sm text-muted-foreground">Price</dt>
      <dd>
        {formatPrice(booking.priceCents)},{" "}
        {paymentLabel(booking.payment, booking.status === "cancelled")}
      </dd>
    </dl>
  );
}
