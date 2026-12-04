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

export const DEMO_LINE =
  "<i>Portfolio demo: Aurora Studio is a fictional salon, no real appointment is made.</i>";

export function bookingLines(d: TelegramBookingData) {
  const date = formatDate(zonedDate(new Date(d.startsAt), d.timeZone));
  const time = `${formatTime(d.startsAt, d.timeZone)}–${formatTime(d.endsAt, d.timeZone)}`;
  return [
    `💇 ${esc(d.serviceName)}`,
    `👤 ${esc(d.staffName)}`,
    `📅 ${date}, ${time}`,
    `💶 ${formatPrice(d.priceCents)}`,
  ].join("\n");
}

const headings = {
  confirmed: "✅ <b>Booking confirmed</b>",
  linked: "🔔 <b>Telegram notifications are on</b> for this booking",
  reminder: "⏰ <b>See you tomorrow!</b>",
  moved: "🔁 <b>Booking moved</b> — the new time:",
  cancelled: "❌ <b>Booking cancelled</b>",
} as const;

export type BookingNotice = keyof typeof headings;

export function bookingNotice(kind: BookingNotice, d: TelegramBookingData, manageUrl?: string) {
  const parts = [headings[kind], bookingLines(d)];
  // Telegram only accepts public http(s) URLs on buttons; a localhost link goes into the text.
  if (manageUrl && !isButtonUrl(manageUrl)) parts.push(`Change or cancel: ${esc(manageUrl)}`);
  if (kind === "cancelled") parts.push("Book another time with /book.");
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

export function serviceButtonLabel(s: { name: string; durationMin: number; priceCents: number }) {
  return `${s.name} · ${formatDuration(s.durationMin)} · ${formatPrice(s.priceCents)}`;
}

export const WELCOME = [
  "👋 <b>Aurora Studio</b> — book a hair, nail or brow appointment right here.",
  "",
  "/book — make a booking",
  "/mybookings — your upcoming bookings",
  "/stop — stop the current booking",
  "",
  DEMO_LINE,
].join("\n");
