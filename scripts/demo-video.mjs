/**
 * Records the ~1-minute portfolio demo video against a running site, in a phone-sized browser:
 * booking (with the mock payment), the Ukrainian version, and the read-only admin panel.
 *
 *   node scripts/demo-video.mjs [site-url]     # default: the live demo
 *
 * Writes docs/demo.mp4 (or docs/demo.webm if ffmpeg is not installed). The booking it makes uses an
 * example.com address, so no email is sent; the nightly demo reset removes it.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";

import { chromium, devices } from "playwright";

const site = (process.argv[2] ?? "https://aurora-booking-liart.vercel.app").replace(/\/$/, "");
const outDir = join(import.meta.dirname, "..", "docs");
const tmpDir = join(outDir, ".video-tmp");
const phone = devices["iPhone 13"];

mkdirSync(tmpDir, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({
  ...phone,
  locale: "en-GB",
  recordVideo: { dir: tmpDir, size: phone.viewport },
});
const page = await context.newPage();

/** A caption bar at the bottom of the screen (re-added after every navigation). */
let currentCaption = "";
async function showCaption() {
  await page
    .evaluate((text) => {
      let bar = document.getElementById("demo-caption");
      if (!bar) {
        bar = document.createElement("div");
        bar.id = "demo-caption";
        Object.assign(bar.style, {
          position: "fixed",
          left: "12px",
          right: "12px",
          bottom: "16px",
          zIndex: "99999",
          padding: "10px 14px",
          borderRadius: "12px",
          background: "rgba(17,17,17,0.88)",
          color: "#fff",
          font: "600 15px/1.35 system-ui, sans-serif",
          textAlign: "center",
          pointerEvents: "none",
        });
        document.body.appendChild(bar);
      }
      bar.textContent = text;
    }, currentCaption)
    .catch(() => {});
}
page.on("load", () => showCaption());
async function caption(text) {
  currentCaption = text;
  await showCaption();
}
const pause = (ms) => page.waitForTimeout(ms);
async function tap(locator) {
  await locator.scrollIntoViewIfNeeded();
  await pause(400);
  await locator.click();
  await page.waitForLoadState("networkidle").catch(() => {});
  await showCaption();
}

// 1. Home
await page.goto(`${site}/en`);
await caption("Online booking for small salons · portfolio demo");
await pause(3000);

// 2. Three steps, only really free times
await caption("3 steps · only really free times");
await tap(page.getByRole("link", { name: "Book now" }));
await pause(800);
await tap(page.getByRole("link", { name: /Brow shaping/ }));
await pause(800);
await tap(page.getByRole("link", { name: /Any available specialist/ }));
await page.getByText(/Free times on|No free times on/).waitFor();
// Date chips are links with ?date=…; skip today's chip and take the first day with free times.
const dates = page
  .getByRole("navigation", { name: "Choose a date" })
  .locator('a[href*="date="]:not(:has-text("dates"))');
for (let i = 1; (await page.locator('input[name="startsAt"]').count()) === 0; i++) {
  const href = await dates.nth(i).getAttribute("href");
  await tap(dates.nth(i));
  await page.waitForURL((url) => href.endsWith(url.search));
  await page.getByText(/Free times on|No free times on/).waitFor();
}
await pause(800);
await tap(page.locator('input[name="startsAt"]').first().locator(".."));
await page.getByLabel("Full name").pressSequentially("Anna Demo", { delay: 60 });
await page.getByLabel("Email").pressSequentially("anna.demo@example.com", { delay: 40 });
await page.getByLabel("Phone").pressSequentially("+380 44 123 4567", { delay: 40 });

// 3. Mock payment
await caption("Pay online: mock provider, Stripe-ready interface");
await tap(page.getByText("Pay online now"));
await pause(600);
await tap(page.getByRole("button", { name: "Confirm booking" }));
await page.getByRole("button", { name: /^Pay / }).waitFor();
await showCaption();
await pause(1800);
await tap(page.getByRole("button", { name: /^Pay / }));
await page.getByRole("heading", { name: "Booking confirmed" }).waitFor();
await caption("Email with a link to reschedule or cancel · reminder the day before");
await pause(3500);

// 4. Ukrainian
await caption("English and Ukrainian · emails in the customer's language");
await tap(page.getByRole("link", { name: "Українська" }));
await page.getByRole("heading", { name: "Запис підтверджено" }).waitFor();
await showCaption();
await pause(3000);
await page.goto(`${site}/uk`);
await pause(2200);

// 5. Admin (read-only demo account)
await page.goto(`${site}/en/login`);
await caption("Admin panel · read-only demo account");
await tap(page.getByRole("button", { name: "Explore the admin panel (demo)" }));
await page.getByRole("heading", { name: "Dashboard" }).waitFor();
await showCaption();
await pause(2200);
await tap(page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Calendar" }));
await pause(2200);
await tap(page.locator('main a[href*="/admin/bookings/"]:not([href$="/new"])').first());
await caption("Changes are blocked by the database (RLS), not just hidden");
await pause(1800);
await page.mouse.wheel(0, 600);
await pause(2500);

// 6. Analytics
await page.goto(`${site}/en/admin/analytics?days=7`);
await caption("Analytics: revenue, popular services, busiest hours");
await pause(2500);
await page.mouse.wheel(0, 700);
await pause(2200);
await page.mouse.wheel(0, 900);
await pause(2500);

await context.close();
await browser.close();

const [recorded] = readdirSync(tmpDir).filter((f) => f.endsWith(".webm"));
const webm = join(outDir, "demo.webm");
renameSync(join(tmpDir, recorded), webm);
rmSync(tmpDir, { recursive: true, force: true });
try {
  const mp4 = join(outDir, "demo.mp4");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", webm, "-pix_fmt", "yuv420p", mp4]);
  rmSync(webm);
  console.log(`Saved ${mp4}`);
} catch {
  console.log(`ffmpeg failed or is not installed: saved ${webm} instead.`);
}
