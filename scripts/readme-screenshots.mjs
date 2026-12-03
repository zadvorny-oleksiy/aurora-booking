// Regenerates the README screenshots (docs/screenshots/*.png).
// Run against the app on :3001 connected to the LOCAL Supabase stack, after the e2e global setup
// (demo data + demo admin): `node scripts/readme-screenshots.mjs`.
import { execFileSync } from "node:child_process";

import { chromium, devices } from "@playwright/test";

const base = process.env.E2E_BASE_URL ?? "http://localhost:3001";
const out = (name) => `docs/screenshots/${name}.png`;

/** Moves the mouse away and lets CSS transitions finish, so no button is caught mid-hover. */
async function settle(page) {
  await page.mouse.move(0, 0);
  await page.waitForTimeout(400);
}
const WOMENS_HAIRCUT = "00000000-0000-4000-8000-000000000101";

// Fresh demo data, so the admin panel shows the sample bookings and no test leftovers.
execFileSync("npx", ["supabase", "db", "query", "select private.reset_demo_data();"]);

const browser = await chromium.launch();

/** A Wednesday 1–2 weeks ahead in salon time: every specialist works, the calendar is open. */
function nextWednesday() {
  const today = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Kyiv" }));
  const date = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() + 7));
  while (date.getUTCDay() !== 3) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

async function openFreeDay(page, path) {
  await page.goto(`${base}${path}&date=${nextWednesday()}`);
  // Streamed in: wait until it is visible, not just present in the hidden template.
  await page.getByText(/Free times on/).waitFor();
}

async function fillBooking(page) {
  const label = page.locator("label", { has: page.locator('input[name="startsAt"]') });
  await label.nth(4).click();
  await page.locator('input[name="startsAt"]:checked').waitFor({ state: "attached" });
  await page.getByLabel("Full name").fill("Emma Novak");
  await page.getByLabel("Email").fill(`emma.${Date.now()}@example.com`);
  await page.getByLabel("Phone").fill("+380 44 555 0123");
}

// --- Desktop: admin panel as the read-only demo admin ---
const adminContext = await browser.newContext({ viewport: { width: 1280, height: 860 } });
let page = await adminContext.newPage();
await page.goto(`${base}/login`);
await page.getByRole("button", { name: "Explore the admin panel (demo)" }).click();
await page.waitForURL(/\/admin/);
await page.goto(`${base}/admin`);
await page.getByRole("heading", { level: 1 }).waitFor();
await page.screenshot({ path: out("admin-dashboard") });
await page.goto(`${base}/admin/calendar?view=week`);
await page.getByRole("heading", { level: 1 }).waitFor();
await page.screenshot({ path: out("admin-calendar") });

// --- Desktop: customer side ---
const desktop = await browser.newContext({ viewport: { width: 1280, height: 860 } });
page = await desktop.newPage();
await page.goto(base);
await page.screenshot({ path: out("home") });

await openFreeDay(page, `/book?service=${WOMENS_HAIRCUT}&staff=any`);
await fillBooking(page);
await page.getByText("Pay online now").click();
await settle(page);
await page.screenshot({ path: out("booking"), fullPage: true });

// --- Mobile: payment and confirmation ---
const mobile = await browser.newContext({
  ...devices["iPhone 13"],
  extraHTTPHeaders: { "x-forwarded-for": "10.9.9.9" },
});
page = await mobile.newPage();
await openFreeDay(page, `/book?service=${WOMENS_HAIRCUT}&staff=any`);
await settle(page);
await page.screenshot({ path: out("mobile-times") });
await fillBooking(page);
await page.getByText("Pay online now").click();
await page.getByRole("button", { name: "Confirm booking" }).click();
await page.getByRole("heading", { name: "Pay Aurora Studio" }).waitFor();
await settle(page);
await page.screenshot({ path: out("mobile-payment") });
await page.getByRole("button", { name: /^Pay / }).click();
await page.getByRole("heading", { name: "Booking confirmed" }).waitFor();
await page.screenshot({ path: out("mobile-confirmed") });

await browser.close();
console.log("Screenshots saved to docs/screenshots/");
