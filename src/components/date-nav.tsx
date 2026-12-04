import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { bookingRules } from "@/lib/booking-rules";
import { formatCalendarChip } from "@/lib/format";
import { cn } from "@/lib/utils";
import { addDays, parseIsoDate } from "@/lib/zoned-time";

import { DateStrip } from "./date-strip";

/**
 * Pick-a-date row: `calendarDays` date chips at a time, starting from `today`, with
 * "Earlier dates" / "Later dates" links. Every chip is a plain link (`href(date)`), so the page
 * works without JavaScript and every step has a shareable URL.
 */
export function DateNav({
  today,
  lastDay,
  date,
  href,
}: {
  today: string;
  lastDay: string;
  /** The selected date. */
  date: string;
  href: (date: string) => string;
}) {
  const page = Math.floor(daysBetween(today, date) / bookingRules.calendarDays);
  const firstShown = addDays(today, page * bookingRules.calendarDays);
  const days = Array.from({ length: bookingRules.calendarDays }, (_, i) =>
    addDays(firstShown, i),
  ).filter((d) => d <= lastDay);

  return (
    <nav aria-label="Choose a date" className="grid gap-2">
      <div className="flex items-center justify-between text-sm">
        {page > 0 ? (
          <Link
            href={href(addDays(firstShown, -bookingRules.calendarDays))}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            ← Earlier dates
          </Link>
        ) : (
          <span />
        )}
        {addDays(firstShown, bookingRules.calendarDays) <= lastDay && (
          <Link
            href={href(addDays(firstShown, bookingRules.calendarDays))}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            Later dates →
          </Link>
        )}
      </div>
      <DateStrip selected={date}>
        {days.map((d) => (
          <li key={d}>
            <Link
              href={href(d)}
              aria-current={d === date ? "date" : undefined}
              className={cn(
                buttonVariants({ variant: d === date ? "default" : "outline" }),
                "h-auto min-w-16 flex-col gap-0 px-3 py-2",
              )}
            >
              <span className="text-xs font-normal">{formatCalendarChip(d).weekday}</span>
              <span>{formatCalendarChip(d).day}</span>
            </Link>
          </li>
        ))}
      </DateStrip>
    </nav>
  );
}

/** The date to show: the requested one if it is bookable, otherwise today. */
export function bookableDate(requested: string | undefined, today: string) {
  const lastDay = addDays(today, bookingRules.maxDaysAhead);
  const date = requested && requested >= today && requested <= lastDay ? requested : today;
  return { date, lastDay };
}

function daysBetween(from: string, to: string) {
  const a = parseIsoDate(from);
  const b = parseIsoDate(to);
  return Math.round(
    (Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / 86_400_000,
  );
}
