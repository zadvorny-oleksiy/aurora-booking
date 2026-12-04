import { bookingRules } from "@/lib/booking-rules";

/** 4500 → "€45.00" */
export function formatPrice(cents: number) {
  return new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency: bookingRules.currency,
  }).format(cents / 100);
}

/** 30 → "30 min", 60 → "1 h", 90 → "1 h 30 min" */
export function formatDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/** Time of day in the salon's time zone, e.g. "09:30". */
export function formatTime(instant: Date | string, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(instant));
}

/** Calendar date for display, e.g. "Mon, 7 Dec 2026" (or "Mon 7 Dec" without the year). `date` is "YYYY-MM-DD". */
export function formatDate(date: string, options: { year?: boolean } = {}) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: options.year === false ? undefined : "numeric",
  }).format(new Date(`${date}T12:00:00Z`));
}

/** Short weekday and day for calendar chips: "2026-12-07" → { weekday: "Mon", day: "7 Dec" }. */
export function formatCalendarChip(date: string) {
  const at = new Date(`${date}T12:00:00Z`);
  return {
    weekday: new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short" }).format(at),
    day: new Intl.DateTimeFormat("en-GB", {
      timeZone: "UTC",
      day: "numeric",
      month: "short",
    }).format(at),
  };
}

/** Whole euros for chart axes and tiles: 4500 → "€45", 1234500 → "€12,345". */
export function formatPriceWhole(cents: number) {
  return new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency: bookingRules.currency,
    maximumFractionDigits: 0,
  }).format(Math.round(cents / 100));
}

/** 0.123 → "12%"; values under 10% keep one decimal: 0.045 → "4.5%". */
export function formatPercent(ratio: number) {
  return new Intl.NumberFormat("en-GB", {
    style: "percent",
    maximumFractionDigits: ratio > 0 && ratio < 0.1 ? 1 : 0,
  }).format(ratio);
}
