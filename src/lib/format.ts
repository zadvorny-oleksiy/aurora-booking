import { intlLocale, type Locale } from "@/i18n/config";
import { bookingRules } from "@/lib/booking-rules";

/*
 * Display formats. Every function takes the page's language; dates and times are always given in
 * the salon's time zone by the caller (never the server's or the browser's).
 */

/** 4500 → "€45.00" (en) / "45,00 €" (uk) */
export function formatPrice(cents: number, locale: Locale = "en") {
  return new Intl.NumberFormat(locale === "uk" ? "uk-UA" : "en-IE", {
    style: "currency",
    currency: bookingRules.currency,
    currencyDisplay: "narrowSymbol",
  }).format(cents / 100);
}

/** Whole euros for chart axes and tiles: 4500 → "€45", 1234500 → "€12,345". */
export function formatPriceWhole(cents: number, locale: Locale = "en") {
  return new Intl.NumberFormat(locale === "uk" ? "uk-UA" : "en-IE", {
    style: "currency",
    currency: bookingRules.currency,
    currencyDisplay: "narrowSymbol",
    maximumFractionDigits: 0,
  }).format(Math.round(cents / 100));
}

const durationUnits = { en: { h: "h", min: "min" }, uk: { h: "год", min: "хв" } } as const;

/** 30 → "30 min", 60 → "1 h", 90 → "1 h 30 min" (uk: "1 год 30 хв") */
export function formatDuration(minutes: number, locale: Locale = "en") {
  const unit = durationUnits[locale];
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} ${unit.min}`;
  return rest === 0 ? `${hours} ${unit.h}` : `${hours} ${unit.h} ${rest} ${unit.min}`;
}

/** Time of day in the salon's time zone, 24-hour, e.g. "09:30". */
export function formatTime(instant: Date | string, timeZone: string, locale: Locale = "en") {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(instant));
}

/**
 * Calendar date for display, e.g. "Mon, 7 Dec 2026" / "пн, 7 груд. 2026 р."
 * (or without the year). `date` is "YYYY-MM-DD".
 */
export function formatDate(date: string, options: { year?: boolean; locale?: Locale } = {}) {
  return new Intl.DateTimeFormat(intlLocale(options.locale ?? "en"), {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: options.year === false ? undefined : "numeric",
  }).format(new Date(`${date}T12:00:00Z`));
}

/** Short weekday and day for calendar chips: "2026-12-07" → { weekday: "Mon", day: "7 Dec" }. */
export function formatCalendarChip(date: string, locale: Locale = "en") {
  const at = new Date(`${date}T12:00:00Z`);
  return {
    weekday: new Intl.DateTimeFormat(intlLocale(locale), {
      timeZone: "UTC",
      weekday: "short",
    }).format(at),
    day: new Intl.DateTimeFormat(intlLocale(locale), {
      timeZone: "UTC",
      day: "numeric",
      month: "short",
    }).format(at),
  };
}

/** 0.123 → "12%"; values under 10% keep one decimal: 0.045 → "4.5%". */
export function formatPercent(ratio: number, locale: Locale = "en") {
  return new Intl.NumberFormat(intlLocale(locale), {
    style: "percent",
    maximumFractionDigits: ratio > 0 && ratio < 0.1 ? 1 : 0,
  }).format(ratio);
}
