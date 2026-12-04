import { expect, test, type Page } from "@playwright/test";

import { fillDetails, newVisitor, openFirstDayWithFreeTimes, pickTime, uniqueId } from "./helpers";
import { waitForEmail } from "./mailpit";

// Services the other test files do not use, so they do not compete for the same times.
const COLOURING = "/book?service=00000000-0000-4000-8000-000000000103&staff=any";
const BLOW_DRY = "/book?service=00000000-0000-4000-8000-000000000104&staff=any";
const MANAGE_URL = /https?:\/\/\S+\/manage\/[A-Za-z0-9_-]{43}/;

/** On a "Change date or time" page: go to the next day that has free times, pick its last one. */
async function pickNewTime(page: Page) {
  const dates = page.getByRole("navigation", { name: "Choose a date" }).getByRole("link");
  await expect(page.getByText(/Free times on|No free times on/)).toBeVisible();
  const selected = await dates.evaluateAll((links) =>
    links.findIndex((l) => l.getAttribute("aria-current") === "date"),
  );
  for (let i = selected + 1; i < (await dates.count()); i++) {
    await dates.nth(i).click();
    await expect(dates.nth(i)).toHaveAttribute("aria-current", "date");
    await expect(page.getByText(/Free times on|No free times on/)).toBeVisible();
    if ((await page.locator('input[name="startsAt"]').count()) > 0) return pickTime(page, "last");
  }
  throw new Error("No free times to move to");
}

test("move a booking with the email link; the old link stops working", async ({ browser }) => {
  const page = await newVisitor(browser);
  const id = uniqueId();
  const email = `e2e-move-${id}@example.com`;

  await openFirstDayWithFreeTimes(page, COLOURING);
  await pickTime(page);
  await fillDetails(page, id);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();

  const confirmation = await waitForEmail(email, /^Booking confirmed: Hair colouring/);
  const firstLink = MANAGE_URL.exec(confirmation)![0];

  await page.goto(firstLink);
  await expect(page.getByRole("heading", { name: "Your booking" })).toBeVisible();
  await page.getByRole("link", { name: "Change date or time" }).click();
  await expect(page.getByRole("heading", { name: "Current booking" })).toBeVisible();
  const newStart = await pickNewTime(page);
  await page.getByRole("button", { name: "Move booking" }).click();
  await expect(page.getByRole("heading", { name: "Booking moved" })).toBeVisible();

  const moved = await waitForEmail(email, /^Booking moved: Hair colouring/);
  expect(moved).toContain("It was on");
  const newLink = MANAGE_URL.exec(moved)![0];
  expect(newLink).not.toBe(firstLink);

  // The old link is dead; the new one shows the new time.
  await page.goto(firstLink);
  await expect(page.getByText(/not valid or has already been used/)).toBeVisible();
  await page.goto(newLink);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Kyiv",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(newStart));
  await expect(page.getByRole("definition").filter({ hasText: time })).toBeVisible();
});

test("a signed-in customer moves their booking from the account page", async ({ browser }) => {
  const page = await newVisitor(browser);
  const id = uniqueId();

  await page.goto("/signup");
  await page.getByLabel("Full name").fill(`Mover ${id}`);
  await page.getByLabel("Email").fill(`e2e-mover-${id}@example.com`);
  await page.getByLabel("Password").fill(`e2e-${id}-pass`);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "My account" })).toBeVisible();

  await openFirstDayWithFreeTimes(page, BLOW_DRY);
  await pickTime(page);
  await page.getByLabel("Phone").fill("+380 44 765 4321");
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();

  await page.goto("/account");
  const upcoming = page.getByRole("region", { name: "Upcoming bookings" });
  const before = await upcoming.getByRole("listitem").first().innerText();
  await upcoming.getByRole("link", { name: /^Reschedule Blow-dry/ }).click();
  await pickNewTime(page);
  await page.getByRole("button", { name: "Move booking" }).click();
  await expect(page.getByRole("heading", { name: "Booking moved" })).toBeVisible();

  await page.goto("/account");
  await expect(upcoming.getByRole("listitem")).toHaveCount(1);
  expect(await upcoming.getByRole("listitem").first().innerText()).not.toBe(before);
});

test("old /cancel links from earlier emails open the manage page", async ({ page }) => {
  const token = "B".repeat(43);
  await page.goto(`/cancel/${token}`);
  await expect(page).toHaveURL(new RegExp(`/manage/${token}$`));
  await expect(page.getByText(/not valid or has already been used/)).toBeVisible();
});
