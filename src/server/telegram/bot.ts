import "server-only";

import { after } from "next/server";

import { localized, type Locale } from "@/i18n/config";
import { getDictionary, validationMessage } from "@/i18n/dictionaries";
import { bookingRules } from "@/lib/booking-rules";
import { getSalonTimeZone, getSiteUrl } from "@/lib/env";
import { formatCalendarChip, formatDate, formatTime } from "@/lib/format";
import { decodeCallback, encodeCallback, type Callback } from "@/lib/telegram/callback";
import {
  bookingLines,
  bookingNotice,
  demoLine,
  isButtonUrl,
  serviceButtonLabel,
  welcome,
} from "@/lib/telegram/messages";
import {
  escapeTelegramHtml as esc,
  nameFromProfile,
  parseSession,
  type Session,
} from "@/lib/telegram/session";
import { createBookingSchema } from "@/lib/validation/booking";
import { telegramLinkCodeSchema, type TelegramUpdate } from "@/lib/validation/telegram";
import { addDays, zonedDate } from "@/lib/zoned-time";
import { getAvailability } from "@/server/availability";
import {
  bookingLocale,
  createBooking,
  emailSelect,
  sendBookingConfirmation,
} from "@/server/bookings";
import { createCancelToken, hashCancelToken } from "@/server/cancel-tokens";
import { getServices, getStaffForService } from "@/server/catalog";
import { createAdminClient } from "@/server/supabase-admin";
import {
  answerCallback,
  editMessage,
  sendMessage,
  type InlineKeyboard,
} from "@/server/telegram/api";
import { notifyTelegram } from "@/server/telegram/notify";

/*
 * The Telegram bot: a booking conversation driven by inline buttons, plus /mybookings.
 *
 * Every step re-checks the data it depends on (the service still exists, the time is still free)
 * and the actual booking goes through the same createBooking() as the website: rate limits, server-side
 * slot check, exclusion constraint. The bot is just another form in front of it.
 *
 * The bot speaks the language of the user's Telegram app (Ukrainian or English); a booking made here
 * remembers it, so its emails and reminders come in the same language.
 *
 * Secret-key client: the bot has no Supabase user; it reads and writes only its own session rows and
 * bookings linked to the chat it is talking to.
 */

type Message = NonNullable<TelegramUpdate["message"]>;
type CallbackQuery = NonNullable<TelegramUpdate["callback_query"]>;

const DAYS_PER_PAGE = 7;
const LAST_PAGE = Math.floor(bookingRules.maxDaysAhead / DAYS_PER_PAGE);

export async function handleTelegramUpdate(update: TelegramUpdate) {
  if (update.callback_query) {
    return handleCallback(update.callback_query, botLocale(update.callback_query.from));
  }
  if (update.message) return handleMessage(update.message, botLocale(update.message.from));
}

/** Ukrainian for Ukrainian-language Telegram apps, English for everyone else. */
export function botLocale(from?: { language_code?: string }): Locale {
  return from?.language_code?.toLowerCase().startsWith("uk") ? "uk" : "en";
}

// ---------------------------------------------------------------------------------------------
// Session storage
// ---------------------------------------------------------------------------------------------

async function loadSession(chatId: number): Promise<Session | null> {
  const { data, error } = await createAdminClient()
    .from("telegram_sessions")
    .select("state")
    .eq("chat_id", chatId)
    .maybeSingle();
  if (error) throw error;
  return data ? parseSession(data.state) : null;
}

async function saveSession(chatId: number, state: Session) {
  const { error } = await createAdminClient()
    .from("telegram_sessions")
    .upsert({ chat_id: chatId, state, updated_at: new Date().toISOString() });
  if (error) throw error;
}

async function clearSession(chatId: number) {
  const { error } = await createAdminClient()
    .from("telegram_sessions")
    .delete()
    .eq("chat_id", chatId);
  if (error) throw error;
}

/** Deletes the session and returns it — atomically, so "Confirm" pressed twice books only once. */
async function takeSession(chatId: number): Promise<Session | null> {
  const { data, error } = await createAdminClient()
    .from("telegram_sessions")
    .delete()
    .eq("chat_id", chatId)
    .select("state")
    .maybeSingle();
  if (error) throw error;
  return data ? parseSession(data.state) : null;
}

// ---------------------------------------------------------------------------------------------
// Text messages and commands
// ---------------------------------------------------------------------------------------------

async function handleMessage(message: Message, lc: Locale) {
  const t = getDictionary(lc).bot;
  if (message.chat.type !== "private" || !message.from || message.from.is_bot) return;
  const chatId = message.chat.id;
  const text = message.text?.trim() ?? "";
  const command = /^\/(\w+)(?:@\w+)?(?:\s+(.*))?$/.exec(text);

  if (command) {
    const [, name, argument] = command;
    switch (name) {
      case "start":
        if (argument) return linkWebsiteBooking(chatId, argument.trim(), lc);
        return sendMessage(chatId, welcome(lc), {
          inline_keyboard: [
            [
              {
                text: t.bookButton,
                callback_data: encodeCallback({ kind: "restart" }),
              },
            ],
          ],
        });
      case "book":
        await saveSession(chatId, { step: "service" });
        return sendMessage(chatId, ...(await serviceStep(lc)));
      case "mybookings":
        return listMyBookings(chatId, lc);
      case "stop":
        await clearSession(chatId);
        return sendMessage(chatId, t.stopped, { remove_keyboard: true });
      default:
        return sendMessage(chatId, welcome(lc));
    }
  }

  const session = await loadSession(chatId);
  if (session?.step === "phone") return receivePhone(chatId, session, message, lc);
  if (session?.step === "email") return receiveEmail(chatId, session, text, lc);
  return sendMessage(chatId, t.hint);
}

async function receivePhone(chatId: number, session: Session, message: Message, lc: Locale) {
  const t = getDictionary(lc);
  // A shared contact must be the sender's own, not someone else's card.
  const shared =
    message.contact && message.contact.user_id === message.from?.id
      ? message.contact.phone_number
      : undefined;
  const raw = shared ? `+${shared.replace(/^\+/, "")}` : (message.text ?? "");
  const phone = createBookingSchema.shape.customerPhone.safeParse(raw);
  if (!phone.success) {
    return sendMessage(
      chatId,
      `${esc(validationMessage(t, phone.error.issues[0].message))} ${t.bot.orShare}`,
    );
  }
  await saveSession(chatId, { ...session, step: "email", phone: phone.data });
  return sendMessage(chatId, t.bot.askEmail, { remove_keyboard: true });
}

async function receiveEmail(chatId: number, session: Session, text: string, lc: Locale) {
  const email = createBookingSchema.shape.customerEmail.safeParse(text);
  if (!email.success) {
    return sendMessage(
      chatId,
      esc(validationMessage(getDictionary(lc), email.error.issues[0].message)),
    );
  }
  const next = { ...session, step: "confirm" as const, email: email.data };
  await saveSession(chatId, next);
  return sendMessage(chatId, ...(await confirmStep(next, lc)));
}

// ---------------------------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------------------------

async function handleCallback(query: CallbackQuery, lc: Locale) {
  const t = getDictionary(lc).bot;
  const chatId = query.message?.chat.id;
  const messageId = query.message?.message_id;
  if (!chatId || !messageId || query.message?.chat.type !== "private") {
    return answerCallback(query.id);
  }
  const callback = decodeCallback(query.data);
  if (!callback) return answerCallback(query.id, t.buttonExpired);

  await answerCallback(query.id);
  const show = (screen: [string, { inline_keyboard: InlineKeyboard }]) =>
    editMessage(chatId, messageId, screen[0], screen[1].inline_keyboard);

  if (callback.kind === "restart") {
    await saveSession(chatId, { step: "service" });
    return show(await serviceStep(lc));
  }
  if (callback.kind === "manage") return sendManageLink(chatId, callback.bookingId, lc);
  if (callback.kind === "confirm") return confirmBooking(chatId, messageId, lc);

  const session = await loadSession(chatId);
  const next = session && advance(session, callback);
  if (!next) {
    await saveSession(chatId, { step: "service" });
    return show(await serviceStep(lc, t.expired));
  }

  if (next.step === "phone") {
    // The time was picked: re-check that it is still free before asking for contact details.
    const free = await isStillFree(next);
    if (!free) {
      const back = { ...next, step: "time" as const, startsAt: undefined };
      await saveSession(chatId, back);
      return show(await timeStep(back, lc, t.slotTaken));
    }
    await saveSession(chatId, { ...next, name: nameFromProfile(query.from) });
    await editMessage(chatId, messageId, await chosenSummary(next, lc));
    return sendMessage(chatId, t.askPhone, {
      keyboard: [[{ text: t.sharePhone, request_contact: true }]],
      resize_keyboard: true,
      one_time_keyboard: true,
    });
  }

  await saveSession(chatId, next);
  if (next.step === "service") return show(await serviceStep(lc));
  if (next.step === "staff") return show(await staffStep(next, lc));
  if (next.step === "date") return show(await dateStep(next, weekOf(next, callback), lc));
  if (next.step === "time") return show(await timeStep(next, lc));
}

/** The conversation's state machine: which button is valid at which step, and what it leads to. */
function advance(s: Session, c: Exclude<Callback, { kind: "restart" | "manage" | "confirm" }>) {
  switch (c.kind) {
    case "service":
      return { step: "staff", serviceId: c.serviceId } satisfies Session;
    case "staff":
      return s.serviceId
        ? ({ step: "date", serviceId: s.serviceId, staffId: c.staffId } satisfies Session)
        : null;
    case "week":
      return s.serviceId && s.staffId ? ({ ...pick(s), step: "date" } satisfies Session) : null;
    case "date":
      return s.serviceId && s.staffId
        ? ({ ...pick(s), step: "time", date: c.date } satisfies Session)
        : null;
    case "time":
      return s.serviceId && s.staffId && s.date
        ? ({ ...pick(s), step: "phone", date: s.date, startsAt: c.startsAt } satisfies Session)
        : null;
    case "back":
      if (c.to === "service") return { step: "service" } satisfies Session;
      if (c.to === "staff" && s.serviceId)
        return { step: "staff", serviceId: s.serviceId } satisfies Session;
      if (c.to === "date" && s.serviceId && s.staffId)
        return { ...pick(s), step: "date", date: s.date } satisfies Session;
      return null;
  }
}

function pick(s: Session) {
  return { serviceId: s.serviceId, staffId: s.staffId };
}

/** Which page of dates to show: the requested one, or the page that holds the chosen date. */
function weekOf(s: Session, c: Callback) {
  if (c.kind === "week") return c.offset;
  if (!s.date) return 0;
  const today = zonedDate(new Date(), getSalonTimeZone());
  const days = Math.round((Date.parse(s.date) - Date.parse(today)) / 86_400_000);
  return Math.max(0, Math.floor(days / DAYS_PER_PAGE));
}

// ---------------------------------------------------------------------------------------------
// Screens: [html text, inline keyboard]
// ---------------------------------------------------------------------------------------------

type Screen = [string, { inline_keyboard: InlineKeyboard }];

const button = (text: string, callback: Callback) => ({
  text,
  callback_data: encodeCallback(callback),
});

async function serviceStep(lc: Locale, note?: string): Promise<Screen> {
  const services = await getServices(lc);
  return [
    [note, getDictionary(lc).bot.step1, demoLine(lc)].filter(Boolean).join("\n\n"),
    {
      inline_keyboard: services.map((s) => [
        button(serviceButtonLabel(s, lc), { kind: "service", serviceId: s.id }),
      ]),
    },
  ];
}

async function staffStep(s: Session, lc: Locale): Promise<Screen> {
  const t = getDictionary(lc);
  const [service, staff] = await Promise.all([
    findService(s.serviceId!, lc),
    getStaffForService(s.serviceId!, lc),
  ]);
  return [
    `<b>${esc(service?.name ?? t.details.service)}</b>\n\n${t.bot.step2}`,
    {
      inline_keyboard: [
        [button(t.bot.anySpecialist, { kind: "staff", staffId: "any" })],
        ...staff.map((m) => [button(m.name, { kind: "staff", staffId: m.id })]),
        [button(t.bot.back, { kind: "back", to: "service" })],
      ],
    },
  ];
}

/** One page of dates; only days that still have free times get a button. */
async function dateStep(s: Session, page: number, lc: Locale, note?: string): Promise<Screen> {
  const t = getDictionary(lc).bot;
  const timeZone = getSalonTimeZone();
  const today = zonedDate(new Date(), timeZone);
  const lastDay = addDays(today, bookingRules.maxDaysAhead);
  const days = Array.from({ length: DAYS_PER_PAGE }, (_, i) =>
    addDays(today, page * DAYS_PER_PAGE + i),
  ).filter((d) => d <= lastDay);
  const free = await Promise.all(
    days.map(async (date) => ({ date, count: (await slotsFor(s, date)).length })),
  );
  const open = free.filter((d) => d.count > 0);

  const dayButtons = open.map(({ date }) => {
    const chip = formatCalendarChip(date, lc);
    return button(`${chip.weekday} ${chip.day}`, { kind: "date", date });
  });
  const rows: InlineKeyboard = [];
  for (let i = 0; i < dayButtons.length; i += 2) rows.push(dayButtons.slice(i, i + 2));
  const nav = [button(t.back, { kind: "back", to: "staff" })];
  if (page > 0) nav.push(button(t.earlier, { kind: "week", offset: page - 1 }));
  if (page < LAST_PAGE) nav.push(button(t.later, { kind: "week", offset: page + 1 }));
  rows.push(nav);

  const heading = await stepHeading(s, lc);
  const body = open.length > 0 ? t.step3 : t.noDays;
  return [[note, heading, body].filter(Boolean).join("\n\n"), { inline_keyboard: rows }];
}

async function timeStep(s: Session, lc: Locale, note?: string): Promise<Screen> {
  const t = getDictionary(lc).bot;
  const timeZone = getSalonTimeZone();
  const slots = await slotsFor(s, s.date!);
  const timeButtons = slots.map((slot) =>
    button(formatTime(slot.start, timeZone, lc), { kind: "time", startsAt: slot.start }),
  );
  const rows: InlineKeyboard = [];
  for (let i = 0; i < timeButtons.length; i += 4) rows.push(timeButtons.slice(i, i + 4));
  rows.push([button(t.otherDays, { kind: "back", to: "date" })]);

  const date = formatDate(s.date!, { locale: lc });
  const body = slots.length > 0 ? t.freeTimesOn(date, esc(timeZone)) : t.noTimesLeft(date);
  return [
    [note, await stepHeading(s, lc), body].filter(Boolean).join("\n\n"),
    { inline_keyboard: rows },
  ];
}

async function confirmStep(s: Session, lc: Locale): Promise<Screen> {
  const t = getDictionary(lc).bot;
  return [
    [
      t.check,
      await chosenSummary(s, lc),
      `👤 ${esc(s.name ?? "")}\n📱 ${esc(s.phone ?? "")}\n📧 ${esc(s.email ?? "")}`,
      demoLine(lc),
    ].join("\n\n"),
    {
      inline_keyboard: [
        [button(t.confirm, { kind: "confirm" })],
        [button(t.startOver, { kind: "restart" })],
      ],
    },
  ];
}

async function stepHeading(s: Session, lc: Locale) {
  const service = await findService(s.serviceId!, lc);
  const staffName = await findStaffName(s, lc);
  return `<b>${esc(service?.name ?? getDictionary(lc).details.service)}</b> · ${esc(staffName)}`;
}

async function chosenSummary(s: Session, lc: Locale) {
  const service = await findService(s.serviceId!, lc);
  const timeZone = getSalonTimeZone();
  return [
    `💇 ${esc(service?.name ?? getDictionary(lc).details.service)}`,
    `👤 ${esc(await findStaffName(s, lc))}`,
    `📅 ${formatDate(s.date!, { locale: lc })}, ${formatTime(s.startsAt!, timeZone, lc)}`,
  ].join("\n");
}

async function findService(id: string, lc: Locale) {
  return (await getServices(lc)).find((x) => x.id === id);
}

async function findStaffName(s: Session, lc: Locale) {
  const t = getDictionary(lc);
  if (s.staffId === "any" || !s.staffId) return t.bot.anySpecialist;
  const staff = await getStaffForService(s.serviceId!, lc);
  return staff.find((m) => m.id === s.staffId)?.name ?? t.details.specialist;
}

function slotsFor(s: Session, date: string) {
  return getAvailability({
    serviceId: s.serviceId!,
    staffId: s.staffId === "any" ? null : s.staffId!,
    date,
  });
}

async function isStillFree(s: Session) {
  const slots = await slotsFor(s, s.date!);
  return slots.some((slot) => Date.parse(slot.start) === Date.parse(s.startsAt!));
}

// ---------------------------------------------------------------------------------------------
// Booking, linking and managing
// ---------------------------------------------------------------------------------------------

async function confirmBooking(chatId: number, messageId: number, lc: Locale) {
  const t = getDictionary(lc).bot;
  const session = await takeSession(chatId);
  const input = createBookingSchema.safeParse({
    serviceId: session?.serviceId,
    staffId: session?.staffId,
    startsAt: session?.startsAt,
    customerName: session?.name,
    customerEmail: session?.email,
    customerPhone: session?.phone,
  });
  if (session?.step !== "confirm" || !input.success) {
    return editMessage(chatId, messageId, t.alreadySent);
  }

  const result = await createBooking(input.data, {
    clientIp: `telegram:${chatId}`,
    customerId: null,
    telegramChatId: chatId,
    locale: lc,
  });
  if (!result.ok) {
    const retry = { ...session, step: "time" as const, startsAt: undefined };
    await saveSession(chatId, retry);
    const note = result.reason === "rate_limited" ? t.rateLimited : t.slotTakenRetry;
    const [text, keyboard] = await timeStep(retry, lc, note);
    return editMessage(chatId, messageId, text, keyboard.inline_keyboard);
  }

  // The usual confirmation email goes out after the reply.
  after(() =>
    sendBookingConfirmation(result.bookingId, result.cancelToken).catch((error) =>
      console.error("[email] telegram booking confirmation:", error),
    ),
  );
  const row = await bookingRow(result.bookingId, lc);
  const manageUrl = `${getSiteUrl()}/${lc}/manage/${result.cancelToken}`;
  await editMessage(
    chatId,
    messageId,
    `${bookingNotice("confirmed", row, lc, manageUrl)}\n\n${t.remindHere} ${demoLine(lc)}`,
    isButtonUrl(manageUrl) ? [[{ text: t.manage, url: manageUrl }]] : undefined,
  );
}

/** /start <code> from the "Get reminders in Telegram" button on the website. */
async function linkWebsiteBooking(chatId: number, code: string, lc: Locale) {
  const parsed = telegramLinkCodeSchema.safeParse(code);
  const { data, error } = parsed.success
    ? await createAdminClient()
        .from("bookings")
        .update({ telegram_chat_id: chatId, telegram_link_hash: null })
        .eq("telegram_link_hash", hashCancelToken(parsed.data))
        .eq("status", "confirmed")
        .gt("starts_at", new Date().toISOString())
        .select(emailSelect)
        .maybeSingle()
    : { data: null, error: null };
  if (error) throw error;
  if (!data) {
    return sendMessage(chatId, `${getDictionary(lc).bot.linkExpired}\n\n${welcome(lc)}`);
  }
  await notifyTelegram(data, "linked");
}

async function listMyBookings(chatId: number, lc: Locale) {
  const t = getDictionary(lc).bot;
  const { data, error } = await createAdminClient()
    .from("bookings")
    .select("id, starts_at, ends_at, services(name, name_uk, price_cents), staff(name)")
    .eq("telegram_chat_id", chatId)
    .eq("status", "confirmed")
    .gt("starts_at", new Date().toISOString())
    .order("starts_at")
    .limit(10);
  if (error) throw error;
  if (data.length === 0) return sendMessage(chatId, t.noUpcoming);

  const timeZone = getSalonTimeZone();
  const text = data
    .map((b, i) =>
      [
        `<b>${i + 1}.</b>`,
        bookingLines(
          {
            serviceName: localized(lc, b.services.name, b.services.name_uk),
            staffName: b.staff.name,
            startsAt: b.starts_at,
            endsAt: b.ends_at,
            priceCents: b.services.price_cents,
            timeZone,
          },
          lc,
        ),
      ].join("\n"),
    )
    .join("\n\n");
  return sendMessage(chatId, `${t.upcoming}\n\n${text}`, {
    inline_keyboard: data.map((b, i) => [
      button(t.manageNumbered(i + 1), { kind: "manage", bookingId: b.id }),
    ]),
  });
}

/**
 * A fresh link to the website's manage page for a booking of THIS chat. Only hashes are stored, so
 * the link cannot be looked up — a new one is issued (and older ones stop working).
 */
async function sendManageLink(chatId: number, bookingId: string, lc: Locale) {
  const t = getDictionary(lc).bot;
  const manage = createCancelToken();
  const { data, error } = await createAdminClient()
    .from("bookings")
    .update({ cancel_token_hash: manage.hash })
    .eq("id", bookingId)
    .eq("telegram_chat_id", chatId)
    .eq("status", "confirmed")
    .gt("starts_at", new Date().toISOString())
    .select("id, locale")
    .maybeSingle();
  if (error) throw error;
  if (!data) return sendMessage(chatId, t.cannotChange);

  // The website page opens in the booking's language, like its emails.
  const url = `${getSiteUrl()}/${bookingLocale(data)}/manage/${manage.token}`;
  return sendMessage(
    chatId,
    isButtonUrl(url) ? t.openPage : t.manageText(esc(url)),
    isButtonUrl(url) ? { inline_keyboard: [[{ text: t.manage, url }]] } : undefined,
  );
}

async function bookingRow(bookingId: string, lc: Locale) {
  const { data, error } = await createAdminClient()
    .from("bookings")
    .select("starts_at, ends_at, services(name, name_uk, price_cents), staff(name)")
    .eq("id", bookingId)
    .single();
  if (error) throw error;
  return {
    serviceName: localized(lc, data.services.name, data.services.name_uk),
    staffName: data.staff.name,
    startsAt: data.starts_at,
    endsAt: data.ends_at,
    priceCents: data.services.price_cents,
    timeZone: getSalonTimeZone(),
  };
}
