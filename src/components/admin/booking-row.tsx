import Link from "@/components/locale-link";

import { StatusBadge } from "@/components/admin/status-badge";
import { localized } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AdminBooking } from "@/server/admin-bookings";

/** One booking in a list: time, service, customer, specialist and status; links to its page. */
export async function BookingRow({
  booking,
  timeZone,
  showStaff = true,
  compact = false,
}: {
  booking: AdminBooking;
  timeZone: string;
  showStaff?: boolean;
  compact?: boolean;
}) {
  const { locale } = await getT();
  return (
    <Link
      href={`/admin/bookings/${booking.id}`}
      className={cn(
        "grid gap-1 rounded-lg border p-3 text-sm transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
        booking.status === "cancelled" && "opacity-60",
      )}
    >
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium tabular-nums">
          {formatTime(booking.starts_at, timeZone, locale)}–
          {formatTime(booking.ends_at, timeZone, locale)}
        </span>
        {!compact && <StatusBadge status={booking.status} />}
      </span>
      <span>{localized(locale, booking.services.name, booking.services.name_uk)}</span>
      <span className="text-muted-foreground">
        {booking.customer_name}
        {showStaff && ` · ${booking.staff.name}`}
      </span>
      {compact && booking.status !== "confirmed" && (
        <span>
          <StatusBadge status={booking.status} />
        </span>
      )}
    </Link>
  );
}
