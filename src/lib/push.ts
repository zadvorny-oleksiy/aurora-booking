import { intlLocale, type Locale } from "@/i18n/config";

/*
 * Push notifications for the mobile app, sent through the Expo Push Service. Pure helpers: the
 * texts and reading Expo's answer. Sending lives in src/server/push.ts.
 */

export type PushKind = "reminder" | "cancelled_by_salon";

export type PushBooking = {
  id: string;
  serviceName: string;
  staffName: string;
  startsAt: string;
  timeZone: string;
};

export type PushMessage = {
  to: string;
  title: string;
  body: string;
  sound: "default";
  /** Read by the app: opens the booking when the notification is tapped. */
  data: { bookingId: string; url: string };
};

const texts = {
  en: {
    reminder: (b: PushBooking, time: string) => ({
      title: "See you tomorrow",
      body: `${b.serviceName} with ${b.staffName} at ${time}.`,
    }),
    cancelled_by_salon: (b: PushBooking, time: string, day: string) => ({
      title: "Booking cancelled by the salon",
      body: `${b.serviceName} on ${day} at ${time} was cancelled. Open the app to book another time.`,
    }),
  },
  uk: {
    reminder: (b: PushBooking, time: string) => ({
      title: "Чекаємо вас завтра",
      body: `${b.serviceName}, майстер ${b.staffName}, о ${time}.`,
    }),
    cancelled_by_salon: (b: PushBooking, time: string, day: string) => ({
      title: "Салон скасував запис",
      body: `${b.serviceName} ${day} о ${time} скасовано. Відкрийте застосунок, щоб обрати інший час.`,
    }),
  },
} satisfies Record<Locale, Record<PushKind, unknown>>;

export function pushMessage(
  kind: PushKind,
  booking: PushBooking,
  locale: Locale,
  token: string,
): PushMessage {
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(intlLocale(locale), { timeZone: booking.timeZone, ...options }).format(
      new Date(booking.startsAt),
    );
  const time = format({ hour: "2-digit", minute: "2-digit" });
  const day = format({ day: "numeric", month: "long" });
  const { title, body } = texts[locale][kind](booking, time, day);
  return {
    to: token,
    title,
    body,
    sound: "default",
    data: { bookingId: booking.id, url: `/bookings/${booking.id}` },
  };
}

type Ticket = { status: "ok" | "error"; details?: { error?: string } };

/**
 * Tokens Expo says no longer exist (the app was uninstalled or the token rotated), from a
 * push/send answer. Tickets come back in the order the messages were sent.
 */
export function deadTokens(messages: { to: string }[], response: unknown): string[] {
  const tickets = (response as { data?: Ticket[] } | null)?.data;
  if (!Array.isArray(tickets)) return [];
  return tickets.flatMap((ticket, i) =>
    ticket?.status === "error" && ticket.details?.error === "DeviceNotRegistered" && messages[i]
      ? [messages[i].to]
      : [],
  );
}
