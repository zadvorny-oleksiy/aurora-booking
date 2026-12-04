import { getT } from "@/i18n/server";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { paymentLabel } from "@/lib/payment-state";
import { zonedDate } from "@/lib/zoned-time";
import type { BookingSummary } from "@/server/bookings";

/** Service, specialist, date, time and price of a booking (no personal data). */
export async function BookingDetails({
  booking,
  timeZone,
}: {
  booking: BookingSummary;
  timeZone: string;
}) {
  const { locale, t } = await getT();
  return (
    <dl className="grid gap-4 rounded-lg border p-6 sm:grid-cols-[8rem_1fr]">
      <dt className="text-sm text-muted-foreground">{t.details.service}</dt>
      <dd>{booking.serviceName}</dd>
      <dt className="text-sm text-muted-foreground">{t.details.specialist}</dt>
      <dd>{booking.staffName}</dd>
      <dt className="text-sm text-muted-foreground">{t.details.date}</dt>
      <dd>{formatDate(zonedDate(new Date(booking.startsAt), timeZone), { locale })}</dd>
      <dt className="text-sm text-muted-foreground">{t.details.time}</dt>
      <dd className="tabular-nums">
        {formatTime(booking.startsAt, timeZone, locale)}–
        {formatTime(booking.endsAt, timeZone, locale)}
      </dd>
      <dt className="text-sm text-muted-foreground">{t.details.price}</dt>
      <dd>
        {formatPrice(booking.priceCents, locale)},{" "}
        {paymentLabel(booking.payment, booking.status === "cancelled", t.payment)}
      </dd>
    </dl>
  );
}
