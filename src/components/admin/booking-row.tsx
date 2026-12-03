import Link from "next/link";

import { StatusBadge } from "@/components/admin/status-badge";
import { formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AdminBooking } from "@/server/admin-bookings";

/** One booking in a list: time, service, customer, specialist and status; links to its page. */
export function BookingRow({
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
          {formatTime(booking.starts_at, timeZone)}–{formatTime(booking.ends_at, timeZone)}
        </span>
        {!compact && <StatusBadge status={booking.status} />}
      </span>
      <span>{booking.services.name}</span>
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
