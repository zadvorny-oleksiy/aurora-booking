import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import { reminderWindow } from "../../src/lib/reminders";
import { uniqueId } from "./helpers";
import { waitForEmail } from "./mailpit";

/** The daily reminder job, called the way Vercel Cron calls it. Runs on the local stack. */

const service = createClient(process.env.E2E_SUPABASE_URL!, process.env.E2E_SUPABASE_SECRET_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const MARCO = "00000000-0000-4000-8000-000000000202";
const MENS_CUT = "00000000-0000-4000-8000-000000000102";
const cron = { Authorization: `Bearer ${process.env.CRON_SECRET}` };

test("the job is closed to anyone without the cron secret", async ({ request }) => {
  expect((await request.get("/api/cron/reminders")).status()).toBe(401);
  const wrong = await request.get("/api/cron/reminders", {
    headers: { Authorization: "Bearer not-the-secret-at-all" },
  });
  expect(wrong.status()).toBe(401);
});

test("tomorrow's customers get one reminder, with a working cancel link", async ({ request }) => {
  const id = uniqueId();
  const email = `e2e-remind-${id}@example.com`;
  // Late evening tomorrow (salon time), outside working hours, so no other test competes for it.
  const window = reminderWindow(new Date(), "Europe/Kyiv");
  const start = new Date(
    Date.parse(window.start) + (22 * 60 + Math.floor(Math.random() * 60)) * 60_000,
  );
  const { data: booking, error } = await service
    .from("bookings")
    .insert({
      service_id: MENS_CUT,
      staff_id: MARCO,
      customer_name: `E2E Reminder ${id}`,
      customer_email: email,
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
    expect(await run.json()).toMatchObject({ date: window.date });

    const text = await waitForEmail(email, /^Reminder: Men's haircut tomorrow at/);
    expect(text).toContain("Specialist: Marco Silva");
    const cancelUrl = /https?:\/\/\S+\/cancel\/[A-Za-z0-9_-]{43}/.exec(text)?.[0];
    expect(cancelUrl).toBeTruthy();

    // A second run does not send it again.
    const again = await request.get("/api/cron/reminders", { headers: cron });
    expect(await again.json()).toMatchObject({ sent: 0 });

    const { data: row } = await service
      .from("bookings")
      .select("reminder_sent_at, cancel_token_hash")
      .eq("id", booking.id)
      .single();
    expect(row?.reminder_sent_at).toBeTruthy();
    expect(row?.cancel_token_hash).toBeTruthy();

    // The link from the reminder opens the booking.
    const page = await request.get(cancelUrl!.replace(/^https?:\/\/[^/]+/, ""));
    expect(await page.text()).toContain("Marco Silva");
  } finally {
    await service.from("bookings").delete().eq("id", booking.id);
  }
});
