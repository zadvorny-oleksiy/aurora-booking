import "server-only";

import { localized } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { getSalonTimeZone, getSiteUrl } from "@/lib/env";
import { bookingNotice, isButtonUrl, type BookingNotice } from "@/lib/telegram/messages";
import { bookingLocale, type EmailRow } from "@/server/bookings";
import { sendMessage, telegramConfig } from "@/server/telegram/api";

/**
 * Tells the booking's Telegram chat (if it has one) that something happened: confirmed, linked,
 * reminder, moved, cancelled. Never throws — email is the main channel, Telegram is extra, and a
 * Telegram outage must not break a booking or a cancellation.
 */
export async function notifyTelegram(row: EmailRow, kind: BookingNotice, manageToken?: string) {
  if (!row.telegram_chat_id || !telegramConfig()) return;
  const locale = bookingLocale(row);
  const manageUrl = manageToken ? `${getSiteUrl()}/${locale}/manage/${manageToken}` : undefined;
  const text = bookingNotice(
    kind,
    {
      serviceName: localized(locale, row.services.name, row.services.name_uk),
      staffName: row.staff.name,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      priceCents: row.services.price_cents,
      timeZone: getSalonTimeZone(),
    },
    locale,
    manageUrl,
  );
  const buttons =
    manageUrl && isButtonUrl(manageUrl)
      ? { inline_keyboard: [[{ text: getDictionary(locale).bot.manage, url: manageUrl }]] }
      : undefined;
  try {
    await sendMessage(row.telegram_chat_id, text, buttons);
  } catch (error) {
    console.error(`[telegram] ${kind} notice for booking ${row.id}:`, error);
  }
}
