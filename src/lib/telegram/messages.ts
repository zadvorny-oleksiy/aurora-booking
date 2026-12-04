import type { Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { formatDate, formatDuration, formatPrice, formatTime } from "@/lib/format";
import { escapeTelegramHtml as esc } from "@/lib/telegram/session";
import { zonedDate } from "@/lib/zoned-time";

/** Texts the bot sends about a booking (HTML parse mode). Pure, so they can be unit-tested. */

export type TelegramBookingData = {
  serviceName: string;
  staffName: string;
  startsAt: string;
  endsAt: string;
  priceCents: number;
  timeZone: string;
};

export function demoLine(locale: Locale) {
  return `<i>${getDictionary(locale).bot.demoLine}</i>`;
}

export function bookingLines(d: TelegramBookingData, locale: Locale) {
  const date = formatDate(zonedDate(new Date(d.startsAt), d.timeZone), { locale });
  const time = `${formatTime(d.startsAt, d.timeZone, locale)}–${formatTime(d.endsAt, d.timeZone, locale)}`;
  return [
    `💇 ${esc(d.serviceName)}`,
    `👤 ${esc(d.staffName)}`,
    `📅 ${date}, ${time}`,
    `💶 ${formatPrice(d.priceCents, locale)}`,
  ].join("\n");
}

export type BookingNotice = "confirmed" | "linked" | "reminder" | "moved" | "cancelled";

export function bookingNotice(
  kind: BookingNotice,
  d: TelegramBookingData,
  locale: Locale,
  manageUrl?: string,
) {
  const t = getDictionary(locale).bot;
  const parts = [t.headings[kind], bookingLines(d, locale)];
  // Telegram only accepts public http(s) URLs on buttons; a localhost link goes into the text.
  if (manageUrl && !isButtonUrl(manageUrl)) parts.push(t.changeOrCancel(esc(manageUrl)));
  if (kind === "cancelled") parts.push(t.bookAgain);
  return parts.join("\n\n");
}

/** Telegram rejects buttons that link to localhost or plain http. */
export function isButtonUrl(url: string) {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === "https:" && hostname !== "localhost" && hostname !== "127.0.0.1";
  } catch {
    return false;
  }
}

export function serviceButtonLabel(
  s: { name: string; durationMin: number; priceCents: number },
  locale: Locale,
) {
  return `${s.name} · ${formatDuration(s.durationMin, locale)} · ${formatPrice(s.priceCents, locale)}`;
}

export function welcome(locale: Locale) {
  return `${getDictionary(locale).bot.welcome}\n\n${demoLine(locale)}`;
}
