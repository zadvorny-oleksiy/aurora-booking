import { createServer, type Server } from "node:http";

import { expect, test, type APIRequestContext } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import { uniqueId } from "./helpers";
import { waitForEmail } from "./mailpit";

/**
 * The Telegram bot, end to end: real webhook route, real database, and a FAKE Telegram API (started
 * here on TELEGRAM_API_URL) that records what the bot sends. Updates are posted to the webhook the
 * way Telegram posts them.
 */

const service = createClient(process.env.E2E_SUPABASE_URL!, process.env.E2E_SUPABASE_SECRET_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const SECRET = process.env.TELEGRAM_WEBHOOK_SECRET!;
const BROWS = "00000000-0000-4000-8000-000000000106";

type Sent = { method: string; body: Record<string, unknown> };
type Button = { text: string; callback_data?: string; url?: string };
let sent: Sent[] = [];
let fakeTelegram: Server;

test.beforeAll(async () => {
  const port = Number(new URL(process.env.TELEGRAM_API_URL!).port);
  fakeTelegram = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      const method = req.url!.split("/").pop()!;
      sent.push({ method, body: JSON.parse(raw || "{}") });
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ ok: true, result: { message_id: 1 } }));
    });
  });
  await new Promise<void>((resolve) => fakeTelegram.listen(port, "127.0.0.1", resolve));
});

test.afterAll(() => new Promise<void>((resolve) => fakeTelegram.close(() => resolve())));

let updateId = 1;
let languageCode = "en";
const user = (chatId: number) => ({
  id: chatId,
  first_name: "Tg",
  last_name: "Customer",
  language_code: languageCode,
});

async function post(request: APIRequestContext, update: object, secret = SECRET) {
  sent = [];
  const response = await request.post("/api/telegram/webhook", {
    headers: { "X-Telegram-Bot-Api-Secret-Token": secret },
    data: { update_id: updateId++, ...update },
  });
  expect(response.status()).toBe(200);
  return sent;
}

function message(chatId: number, fields: object) {
  return {
    message: {
      message_id: updateId,
      chat: { id: chatId, type: "private" },
      from: user(chatId),
      ...fields,
    },
  };
}

function press(chatId: number, data: string) {
  return {
    callback_query: {
      id: String(updateId),
      from: user(chatId),
      message: { message_id: 42, chat: { id: chatId, type: "private" } },
      data,
    },
  };
}

/** Text and buttons of the last message the bot sent or edited. */
function screen(calls: Sent[]) {
  const last = [...calls]
    .reverse()
    .find((c) => c.method === "sendMessage" || c.method === "editMessageText");
  expect(last, "the bot replied").toBeTruthy();
  const markup = last!.body.reply_markup as { inline_keyboard?: Button[][] } | undefined;
  return { text: String(last!.body.text), buttons: (markup?.inline_keyboard ?? []).flat() };
}

function newChatId() {
  return 100_000_000 + Math.floor(Math.random() * 800_000_000);
}

test("the webhook only accepts Telegram's secret", async ({ request }) => {
  for (const secret of [undefined, "wrong-secret-wrong-secret"]) {
    const response = await request.post("/api/telegram/webhook", {
      headers: secret ? { "X-Telegram-Bot-Api-Secret-Token": secret } : {},
      data: { update_id: 1 },
    });
    expect(response.status()).toBe(401);
  }
});

test("book in Telegram from /book to confirmation, once", async ({ request }) => {
  const chatId = newChatId();
  const email = `e2e-tg-${uniqueId()}@example.com`;

  let s = screen(await post(request, message(chatId, { text: "/book" })));
  expect(s.text).toContain("Choose a service");
  const brows = s.buttons.find((b) => b.text.startsWith("Brow shaping"))!;

  s = screen(await post(request, press(chatId, brows.callback_data!)));
  expect(s.text).toContain("Choose a specialist");
  s = screen(await post(request, press(chatId, "p:any")));

  // Page through the dates until a day has free times (the first page may be fully booked).
  while (!s.buttons.some((b) => b.callback_data?.startsWith("d:"))) {
    const later = s.buttons.find((b) => b.text === "Later ›");
    expect(later, "a later page of dates").toBeTruthy();
    s = screen(await post(request, press(chatId, later!.callback_data!)));
  }
  const day = s.buttons.find((b) => b.callback_data?.startsWith("d:"))!;
  s = screen(await post(request, press(chatId, day.callback_data!)));
  expect(s.text).toContain("Free times on");
  const time = s.buttons.find((b) => b.callback_data?.startsWith("t:"))!;

  s = screen(await post(request, press(chatId, time.callback_data!)));
  expect(s.text).toContain("phone number");

  // Someone else's contact card is not accepted as the customer's phone.
  s = screen(
    await post(request, message(chatId, { contact: { phone_number: "380441112233", user_id: 1 } })),
  );
  expect(s.text).toContain("Share my phone number");
  s = screen(
    await post(
      request,
      message(chatId, { contact: { phone_number: "380441234567", user_id: chatId } }),
    ),
  );
  expect(s.text).toContain("email");

  s = screen(await post(request, message(chatId, { text: "not an email" })));
  expect(s.text).toContain("valid email");
  s = screen(await post(request, message(chatId, { text: email })));
  expect(s.text).toContain("Check your booking");
  expect(s.text).toContain("Brow shaping");
  expect(s.text).toContain("+380441234567");

  s = screen(await post(request, press(chatId, "ok")));
  expect(s.text).toContain("Booking confirmed");
  await waitForEmail(email, /^Booking confirmed: Brow shaping/);

  const { data: booking } = await service
    .from("bookings")
    .select("id, telegram_chat_id, customer_name, customer_phone")
    .eq("customer_email", email)
    .single();
  expect(booking).toMatchObject({
    telegram_chat_id: chatId,
    customer_name: "Tg Customer",
    customer_phone: "+380441234567",
  });

  // Pressing Confirm again does not book a second time.
  s = screen(await post(request, press(chatId, "ok")));
  expect(s.text).toContain("already been sent");
  const { count } = await service
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("customer_email", email);
  expect(count).toBe(1);

  // /mybookings lists it, and "Change or cancel" gives a working link to the website.
  s = screen(await post(request, message(chatId, { text: "/mybookings" })));
  expect(s.text).toContain("Brow shaping");
  s = screen(await post(request, press(chatId, `m:${booking!.id}`)));
  const link = /\/manage\/[A-Za-z0-9_-]{43}/.exec(s.text)?.[0];
  expect(link).toBeTruthy();
  expect(await (await request.get(link!)).text()).toContain("Sofia Kim");

  // Another chat cannot get a link for this booking.
  s = screen(await post(request, press(newChatId(), `m:${booking!.id}`)));
  expect(s.text).toContain("can no longer be changed");
});

test("the bot speaks Ukrainian to a Ukrainian Telegram app", async ({ request }) => {
  languageCode = "uk";
  try {
    const chatId = newChatId();
    let s = screen(await post(request, message(chatId, { text: "/book" })));
    expect(s.text).toContain("Оберіть послугу");
    const brows = s.buttons.find((b) => b.text.startsWith("Корекція брів"))!;
    expect(brows.text).toContain("30 хв");
    s = screen(await post(request, press(chatId, brows.callback_data!)));
    expect(s.text).toContain("Оберіть майстра");
    expect(s.buttons.map((b) => b.text)).toContain("Будь-який вільний майстер");
  } finally {
    languageCode = "en";
  }
});

test("a website booking gets Telegram notifications with a one-time link", async ({ request }) => {
  const chatId = newChatId();
  const start = new Date(Date.UTC(2031, 0, 1) + Math.floor(Math.random() * 50_000) * 60_000);
  const { data: booking, error } = await service
    .from("bookings")
    .insert({
      service_id: BROWS,
      staff_id: "00000000-0000-4000-8000-000000000203",
      customer_name: "Web Customer",
      customer_email: `e2e-tglink-${uniqueId()}@example.com`,
      customer_phone: "+380 44 123 4567",
      starts_at: start.toISOString(),
      ends_at: new Date(start.getTime() + 30 * 60_000).toISOString(),
    })
    .select("id")
    .single();
  if (error) throw error;

  const redirect = await request.get(`/en/book/confirmed/${booking.id}/telegram`, {
    maxRedirects: 0,
  });
  expect(redirect.status()).toBe(303);
  const location = redirect.headers().location;
  expect(location).toMatch(/^https:\/\/t\.me\/AuroraE2EBot\?start=[A-Za-z0-9_-]{43}$/);
  const code = new URL(location).searchParams.get("start");

  let s = screen(await post(request, message(chatId, { text: `/start ${code}` })));
  expect(s.text).toContain("Telegram notifications are on");
  const { data: row } = await service
    .from("bookings")
    .select("telegram_chat_id, telegram_link_hash")
    .eq("id", booking.id)
    .single();
  expect(row).toEqual({ telegram_chat_id: chatId, telegram_link_hash: null });

  // The code works once.
  s = screen(await post(request, message(newChatId(), { text: `/start ${code}` })));
  expect(s.text).toContain("expired or was already used");

  await service.from("bookings").delete().eq("id", booking.id);
});
