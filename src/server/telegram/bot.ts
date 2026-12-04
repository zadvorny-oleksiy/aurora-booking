import "server-only";

import { after } from "next/server";

import { bookingRules } from "@/lib/booking-rules";
import { getSalonTimeZone } from "@/lib/env";
import { formatCalendarChip, formatDate, formatTime } from "@/lib/format";
import { decodeCallback, encodeCallback, type Callback } from "@/lib/telegram/callback";
import {
  bookingLines,
  bookingNotice,
  DEMO_LINE,
  isButtonUrl,
  serviceButtonLabel,
  WELCOME,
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
import { createBooking, emailSelect, sendBookingConfirmation } from "@/server/bookings";
import { createCancelToken, hashCancelToken } from "@/server/cancel-tokens";
import { getServices, getStaffForService } from "@/server/catalog";
import { getSiteUrl } from "@/lib/env";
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
 * Secret-key client: the bot has no Supabase user; it reads and writes only its own session rows and
 * bookings linked to the chat it is talking to.
 */

type Message = NonNullable<TelegramUpdate["message"]>;
type CallbackQuery = NonNullable<TelegramUpdate["callback_query"]>;

const DAYS_PER_PAGE = 7;
const LAST_PAGE = Math.floor(bookingRules.maxDaysAhead / DAYS_PER_PAGE);

export async function handleTelegramUpdate(update: TelegramUpdate) {
  if (update.callback_query) return handleCallback(update.callback_query);
  if (update.message) return handleMessage(update.message);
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

async function handleMessage(message: Message) {
  if (message.chat.type !== "private" || !message.from || message.from.is_bot) return;
  const chatId = message.chat.id;
  const text = message.text?.trim() ?? "";
  const command = /^\/(\w+)(?:@\w+)?(?:\s+(.*))?$/.exec(text);

  if (command) {
    const [, name, argument] = command;
    switch (name) {
      case "start":
        if (argument) return linkWebsiteBooking(chatId, argument.trim());
        return sendMessage(chatId, WELCOME, {
          inline_keyboard: [
            [
              {
                text: "📅 Book an appointment",
                callback_data: encodeCallback({ kind: "restart" }),
              },
            ],
          ],
        });
      case "book":
        await saveSession(chatId, { step: "service" });
        return sendMessage(chatId, ...(await serviceStep()));
      case "mybookings":
        return listMyBookings(chatId);
      case "stop":
        await clearSession(chatId);
        return sendMessage(chatId, "Stopped. Start again any time with /book.", {
          remove_keyboard: true,
        });
      default:
        return sendMessage(chatId, WELCOME);
    }
  }

  const session = await loadSession(chatId);
  if (session?.step === "phone") return receivePhone(chatId, session, message);
  if (session?.step === "email") return receiveEmail(chatId, session, text);
  return sendMessage(chatId, "To make a booking, send /book. Your bookings: /mybookings.");
}

async function receivePhone(chatId: number, session: Session, message: Message) {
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
      `${esc(phone.error.issues[0].message)} Or press “Share my phone number”.`,
    );
  }
  await saveSession(chatId, { ...session, step: "email", phone: phone.data });
  return sendMessage(
    chatId,
    "📧 Your email? We send the confirmation and a link to change or cancel the booking there.",
    { remove_keyboard: true },
  );
}

async function receiveEmail(chatId: number, session: Session, text: string) {
  const email = createBookingSchema.shape.customerEmail.safeParse(text);
  if (!email.success) return sendMessage(chatId, esc(email.error.issues[0].message));
  const next = { ...session, step: "confirm" as const, email: email.data };
  await saveSession(chatId, next);
  return sendMessage(chatId, ...(await confirmStep(next)));
}

// ---------------------------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------------------------

async function handleCallback(query: CallbackQuery) {
  const chatId = query.message?.chat.id;
  const messageId = query.message?.message_id;
  if (!chatId || !messageId || query.message?.chat.type !== "private") {
    return answerCallback(query.id);
  }
  const callback = decodeCallback(query.data);
  if (!callback) return answerCallback(query.id, "This button has expired.");

  await answerCallback(query.id);
  const show = (screen: [string, { inline_keyboard: InlineKeyboard }]) =>
    editMessage(chatId, messageId, screen[0], screen[1].inline_keyboard);

  if (callback.kind === "restart") {
    await saveSession(chatId, { step: "service" });
    return show(await serviceStep());
  }
  if (callback.kind === "manage") return sendManageLink(chatId, callback.bookingId);
  if (callback.kind === "confirm") return confirmBooking(chatId, messageId);

  const session = await loadSession(chatId);
  const next = session && advance(session, callback);
  if (!next) {
    await saveSession(chatId, { step: "service" });
    return show(await serviceStep("That step has expired, let's start again."));
  }

  if (next.step === "phone") {
    // The time was picked: re-check that it is still free before asking for contact details.
    const free = await isStillFree(next);
    if (!free) {
      const back = { ...next, step: "time" as const, startsAt: undefined };
      await saveSession(chatId, back);
      return show(await timeStep(back, "Sorry, this time has just been taken."));
    }
    await saveSession(chatId, { ...next, name: nameFromProfile(query.from) });
    await editMessage(chatId, messageId, await chosenSummary(next));
    return sendMessage(
      chatId,
      "📱 Your phone number? Press the button below, or type it (e.g. +380 44 123 4567).",
      {
        keyboard: [[{ text: "Share my phone number", request_contact: true }]],
        resize_keyboard: true,
        one_time_keyboard: true,
      },
    );
  }

  await saveSession(chatId, next);
  if (next.step === "service") return show(await serviceStep());
  if (next.step === "staff") return show(await staffStep(next));
  if (next.step === "date") return show(await dateStep(next, weekOf(next, callback)));
  if (next.step === "time") return show(await timeStep(next));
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

async function serviceStep(note?: string): Promise<Screen> {
  const services = await getServices();
  return [
    [note, "<b>Step 1 of 3.</b> Choose a service:", DEMO_LINE].filter(Boolean).join("\n\n"),
    {
      inline_keyboard: services.map((s) => [
        button(serviceButtonLabel(s), { kind: "service", serviceId: s.id }),
      ]),
    },
  ];
}

async function staffStep(s: Session): Promise<Screen> {
  const [service, staff] = await Promise.all([
    findService(s.serviceId!),
    getStaffForService(s.serviceId!),
  ]);
  return [
    `<b>${esc(service?.name ?? "Service")}</b>\n\n<b>Step 2 of 3.</b> Choose a specialist:`,
    {
      inline_keyboard: [
        [button("Any available specialist", { kind: "staff", staffId: "any" })],
        ...staff.map((m) => [button(m.name, { kind: "staff", staffId: m.id })]),
        [button("« Back", { kind: "back", to: "service" })],
      ],
    },
  ];
}

/** One page of dates; only days that still have free times get a button. */
async function dateStep(s: Session, page: number, note?: string): Promise<Screen> {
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
    const chip = formatCalendarChip(date);
    return button(`${chip.weekday} ${chip.day}`, { kind: "date", date });
  });
  const rows: InlineKeyboard = [];
  for (let i = 0; i < dayButtons.length; i += 2) rows.push(dayButtons.slice(i, i + 2));
  const nav = [button("« Back", { kind: "back", to: "staff" })];
  if (page > 0) nav.push(button("‹ Earlier", { kind: "week", offset: page - 1 }));
  if (page < LAST_PAGE) nav.push(button("Later ›", { kind: "week", offset: page + 1 }));
  rows.push(nav);

  const heading = await stepHeading(s);
  const body =
    open.length > 0
      ? "<b>Step 3 of 3.</b> Choose a day:"
      : "No free times on these days. Try later dates.";
  return [[note, heading, body].filter(Boolean).join("\n\n"), { inline_keyboard: rows }];
}

async function timeStep(s: Session, note?: string): Promise<Screen> {
  const timeZone = getSalonTimeZone();
  const slots = await slotsFor(s, s.date!);
  const timeButtons = slots.map((slot) =>
    button(formatTime(slot.start, timeZone), { kind: "time", startsAt: slot.start }),
  );
  const rows: InlineKeyboard = [];
  for (let i = 0; i < timeButtons.length; i += 4) rows.push(timeButtons.slice(i, i + 4));
  rows.push([button("« Other days", { kind: "back", to: "date" })]);

  const body =
    slots.length > 0
      ? `Free times on <b>${formatDate(s.date!)}</b> (${esc(timeZone)}):`
      : `No free times left on ${formatDate(s.date!)}.`;
  return [
    [note, await stepHeading(s), body].filter(Boolean).join("\n\n"),
    { inline_keyboard: rows },
  ];
}

async function confirmStep(s: Session): Promise<Screen> {
  return [
    [
      "<b>Check your booking</b>",
      await chosenSummary(s),
      `👤 ${esc(s.name ?? "")}\n📱 ${esc(s.phone ?? "")}\n📧 ${esc(s.email ?? "")}`,
      DEMO_LINE,
    ].join("\n\n"),
    {
      inline_keyboard: [
        [button("✅ Confirm booking", { kind: "confirm" })],
        [button("Start over", { kind: "restart" })],
      ],
    },
  ];
}

async function stepHeading(s: Session) {
  const service = await findService(s.serviceId!);
  const staffName = await findStaffName(s);
  return `<b>${esc(service?.name ?? "Service")}</b> · ${esc(staffName)}`;
}

async function chosenSummary(s: Session) {
  const service = await findService(s.serviceId!);
  const timeZone = getSalonTimeZone();
  return [
    `💇 ${esc(service?.name ?? "Service")}`,
    `👤 ${esc(await findStaffName(s))}`,
    `📅 ${formatDate(s.date!)}, ${formatTime(s.startsAt!, timeZone)}`,
  ].join("\n");
}

async function findService(id: string) {
  return (await getServices()).find((x) => x.id === id);
}

async function findStaffName(s: Session) {
  if (s.staffId === "any" || !s.staffId) return "Any available specialist";
  const staff = await getStaffForService(s.serviceId!);
  return staff.find((m) => m.id === s.staffId)?.name ?? "Specialist";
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

async function confirmBooking(chatId: number, messageId: number) {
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
    return editMessage(
      chatId,
      messageId,
      "This booking has already been sent or has expired. Start again with /book.",
    );
  }

  const result = await createBooking(input.data, {
    clientIp: `telegram:${chatId}`,
    customerId: null,
    telegramChatId: chatId,
  });
  if (!result.ok) {
    const retry = { ...session, step: "time" as const, startsAt: undefined };
    await saveSession(chatId, retry);
    const note =
      result.reason === "rate_limited"
        ? "Too many booking attempts. Please wait a few minutes and try again."
        : "Sorry, this time has just been taken. Please choose another one.";
    const [text, keyboard] = await timeStep(retry, note);
    return editMessage(chatId, messageId, text, keyboard.inline_keyboard);
  }

  // The usual confirmation email goes out after the reply.
  after(() =>
    sendBookingConfirmation(result.bookingId, result.cancelToken).catch((error) =>
      console.error("[email] telegram booking confirmation:", error),
    ),
  );
  const row = await bookingRow(result.bookingId);
  const manageUrl = `${getSiteUrl()}/manage/${result.cancelToken}`;
  await editMessage(
    chatId,
    messageId,
    `${bookingNotice("confirmed", row, manageUrl)}\n\nWe will remind you here the day before. ${DEMO_LINE}`,
    isButtonUrl(manageUrl) ? [[{ text: "Change or cancel", url: manageUrl }]] : undefined,
  );
}

/** /start <code> from the "Get reminders in Telegram" button on the website. */
async function linkWebsiteBooking(chatId: number, code: string) {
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
    return sendMessage(chatId, "This link has expired or was already used.\n\n" + WELCOME);
  }
  await notifyTelegram(data, "linked");
}

async function listMyBookings(chatId: number) {
  const { data, error } = await createAdminClient()
    .from("bookings")
    .select("id, starts_at, ends_at, services(name, price_cents), staff(name)")
    .eq("telegram_chat_id", chatId)
    .eq("status", "confirmed")
    .gt("starts_at", new Date().toISOString())
    .order("starts_at")
    .limit(10);
  if (error) throw error;
  if (data.length === 0) return sendMessage(chatId, "No upcoming bookings. Make one with /book.");

  const timeZone = getSalonTimeZone();
  const text = data
    .map((b, i) =>
      [
        `<b>${i + 1}.</b>`,
        bookingLines({
          serviceName: b.services.name,
          staffName: b.staff.name,
          startsAt: b.starts_at,
          endsAt: b.ends_at,
          priceCents: b.services.price_cents,
          timeZone,
        }),
      ].join("\n"),
    )
    .join("\n\n");
  return sendMessage(chatId, `<b>Your upcoming bookings</b>\n\n${text}`, {
    inline_keyboard: data.map((b, i) => [
      button(`Change or cancel #${i + 1}`, { kind: "manage", bookingId: b.id }),
    ]),
  });
}

/**
 * A fresh link to the website's manage page for a booking of THIS chat. Only hashes are stored, so
 * the link cannot be looked up — a new one is issued (and older ones stop working).
 */
async function sendManageLink(chatId: number, bookingId: string) {
  const manage = createCancelToken();
  const { data, error } = await createAdminClient()
    .from("bookings")
    .update({ cancel_token_hash: manage.hash })
    .eq("id", bookingId)
    .eq("telegram_chat_id", chatId)
    .eq("status", "confirmed")
    .gt("starts_at", new Date().toISOString())
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) return sendMessage(chatId, "This booking can no longer be changed online.");

  const url = `${getSiteUrl()}/manage/${manage.token}`;
  return sendMessage(
    chatId,
    isButtonUrl(url)
      ? "Open the page to move or cancel this booking. Older links stop working."
      : `Move or cancel this booking: ${esc(url)}`,
    isButtonUrl(url) ? { inline_keyboard: [[{ text: "Change or cancel", url }]] } : undefined,
  );
}

async function bookingRow(bookingId: string) {
  const { data, error } = await createAdminClient()
    .from("bookings")
    .select("starts_at, ends_at, services(name, price_cents), staff(name)")
    .eq("id", bookingId)
    .single();
  if (error) throw error;
  return {
    serviceName: data.services.name,
    staffName: data.staff.name,
    startsAt: data.starts_at,
    endsAt: data.ends_at,
    priceCents: data.services.price_cents,
    timeZone: getSalonTimeZone(),
  };
}
