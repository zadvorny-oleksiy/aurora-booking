import { createServer, type Server } from "node:http";

import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import { reminderWindow } from "../../src/lib/reminders";
import { uniqueId } from "./helpers";

/**
 * Push notifications for the mobile app: registering a device through the API, the database rules
 * around tokens, and the reminder job sending to a fake Expo push service (EXPO_PUSH_API_URL).
 */

const url = process.env.E2E_SUPABASE_URL!;
const publishableKey = process.env.E2E_SUPABASE_PUBLISHABLE_KEY!;
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(url, process.env.E2E_SUPABASE_SECRET_KEY!, options);
const MARCO = "00000000-0000-4000-8000-000000000202";
const MENS_CUT = "00000000-0000-4000-8000-000000000102";
const cron = { Authorization: `Bearer ${process.env.CRON_SECRET}` };

type PushMessage = { to: string; title: string; body: string; data: { bookingId: string } };
let received: PushMessage[] = [];
let fakeExpo: Server;

test.beforeAll(async () => {
  const port = Number(new URL(process.env.EXPO_PUSH_API_URL!).port);
  fakeExpo = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      const messages = JSON.parse(raw) as PushMessage[];
      received.push(...messages);
      // Tokens containing "Gone" behave like an uninstalled app.
      const data = messages.map((m) =>
        m.to.includes("Gone")
          ? { status: "error", details: { error: "DeviceNotRegistered" } }
          : { status: "ok", id: "ticket" },
      );
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ data }));
    });
  });
  await new Promise<void>((resolve) => fakeExpo.listen(port, "127.0.0.1", resolve));
});

test.afterAll(() => new Promise<void>((resolve) => fakeExpo.close(() => resolve())));
test.beforeEach(() => {
  received = [];
});

async function newCustomer() {
  const id = uniqueId();
  const email = `e2e-push-${id}@example.com`;
  const password = `e2e-${id}-pass`;
  const { data, error } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  const client = createClient(url, publishableKey, options);
  const { data: signIn, error: signInError } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (signInError) throw signInError;
  return {
    userId: data.user.id,
    client,
    auth: { authorization: `Bearer ${signIn.session.access_token}` },
  };
}

const token = (label: string) => `ExponentPushToken[${label}${uniqueId()}]`;

test("a device registers, moves to whoever signs in on it, and unregisters", async ({
  request,
}) => {
  const ann = await newCustomer();
  const bob = await newCustomer();
  const device = token("phone");

  expect(
    (
      await request.put("/api/v1/me/push-token", { data: { token: device, platform: "ios" } })
    ).status(),
  ).toBe(401);
  const bad = await request.put("/api/v1/me/push-token", {
    headers: ann.auth,
    data: { token: "not-a-token", platform: "ios" },
  });
  expect(bad.status()).toBe(400);

  const put = await request.put("/api/v1/me/push-token", {
    headers: ann.auth,
    data: { token: device, platform: "ios", locale: "uk" },
  });
  expect(put.status()).toBe(200);
  expect((await ann.client.from("push_tokens").select("token, locale")).data).toEqual([
    { token: device, locale: "uk" },
  ]);
  // Bob cannot see Ann's device…
  expect((await bob.client.from("push_tokens").select("token")).data).toEqual([]);
  // …nor insert rows directly, bypassing the API.
  const direct = await bob.client
    .from("push_tokens")
    .insert({ user_id: bob.userId, token: token("direct"), platform: "ios" });
  expect(direct.error?.code).toBe("42501");

  // Bob signs in on the same phone: the device is now his.
  await request.put("/api/v1/me/push-token", {
    headers: bob.auth,
    data: { token: device, platform: "ios" },
  });
  expect((await ann.client.from("push_tokens").select("token")).data).toEqual([]);

  // Ann cannot unregister Bob's device; Bob can.
  await request.delete("/api/v1/me/push-token", { headers: ann.auth, data: { token: device } });
  expect((await bob.client.from("push_tokens").select("token")).data).toHaveLength(1);
  const del = await request.delete("/api/v1/me/push-token", {
    headers: bob.auth,
    data: { token: device },
  });
  expect(del.status()).toBe(200);
  expect((await bob.client.from("push_tokens").select("token")).data).toEqual([]);
});

test("tomorrow's reminder goes to the customer's phones; dead tokens are removed", async ({
  request,
}) => {
  const customer = await newCustomer();
  const phone = token("live");
  const oldPhone = token("Gone");
  for (const device of [phone, oldPhone]) {
    await request.put("/api/v1/me/push-token", {
      headers: customer.auth,
      data: { token: device, platform: "android" },
    });
  }

  const window = reminderWindow(new Date(), "Europe/Kyiv");
  const start = new Date(
    Date.parse(window.start) + (22 * 60 + Math.floor(Math.random() * 60)) * 60_000,
  );
  const { data: booking, error } = await service
    .from("bookings")
    .insert({
      service_id: MENS_CUT,
      staff_id: MARCO,
      customer_id: customer.userId,
      customer_name: "E2E Push",
      customer_email: `e2e-push-booking-${uniqueId()}@example.com`,
      customer_phone: "+380 44 123 4567",
      starts_at: start.toISOString(),
      ends_at: new Date(start.getTime() + 30 * 60_000).toISOString(),
    })
    .select("id")
    .single();
  if (error) throw error;

  try {
    const run = await request.get("/api/cron/reminders", { headers: cron });
    expect(run.status()).toBe(200);

    const mine = received.filter((m) => m.data.bookingId === booking.id);
    expect(mine.map((m) => m.to).sort()).toEqual([oldPhone, phone].sort());
    expect(mine[0]).toMatchObject({ title: "See you tomorrow" });
    expect(mine[0].body).toContain("Men's haircut with Marco Silva");

    await expect
      .poll(async () => (await customer.client.from("push_tokens").select("token")).data)
      .toEqual([{ token: phone }]);
  } finally {
    await service.from("bookings").delete().eq("id", booking.id);
  }
});
