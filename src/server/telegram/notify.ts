import "server-only";

import { getSalonTimeZone, getSiteUrl } from "@/lib/env";
import { bookingNotice, isButtonUrl, type BookingNotice } from "@/lib/telegram/messages";
import type { EmailRow } from "@/server/bookings";
import { sendMessage, telegramConfig } from "@/server/telegram/api";

/**
 * Tells the booking's Telegram chat (if it has one) that something happened: confirmed, linked,
 * reminder, moved, cancelled. Never throws — email is the main channel, Telegram is extra, and a
 * Telegram outage must not break a booking or a cancellation.
 */
export async function notifyTelegram(row: EmailRow, kind: BookingNotice, manageToken?: string) {
  if (!row.telegram_chat_id || !telegramConfig()) return;
  const manageUrl = manageToken ? `${getSiteUrl()}/manage/${manageToken}` : undefined;
  const text = bookingNotice(
    kind,
    {
      serviceName: row.services.name,
      staffName: row.staff.name,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      priceCents: row.services.price_cents,
      timeZone: getSalonTimeZone(),
    },
    manageUrl,
  );
  const buttons =
    manageUrl && isButtonUrl(manageUrl)
      ? { inline_keyboard: [[{ text: "Change or cancel", url: manageUrl }]] }
      : undefined;
  try {
    await sendMessage(row.telegram_chat_id, text, buttons);
  } catch (error) {
    console.error(`[telegram] ${kind} notice for booking ${row.id}:`, error);
  }
}
