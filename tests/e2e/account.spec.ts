import { expect, test } from "@playwright/test";

import { newVisitor, openFirstDayWithFreeTimes, pickTime, uniqueId } from "./helpers";

// Men's haircut with Marco: a service the other test files do not use.
const MENS_CUT = "/book?service=00000000-0000-4000-8000-000000000102&staff=any";

test("a signed-in customer sees and cancels their own booking", async ({ browser }) => {
  const page = await newVisitor(browser);
  const id = uniqueId();
  const email = `e2e-account-${id}@example.com`;

  // The local stack auto-confirms emails, so sign-up signs the user in straight away.
  await page.goto("/signup");
  await page.getByLabel("Full name").fill(`Account ${id}`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(`e2e-${id}-pass`);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "My account" })).toBeVisible();
  await expect(page.getByText("No upcoming bookings.")).toBeVisible();

  // Name and email are filled in from the account.
  await openFirstDayWithFreeTimes(page, MENS_CUT);
  await expect(page.getByLabel("Email")).toHaveValue(email);
  await pickTime(page);
  await page.getByLabel("Phone").fill("+380 44 765 4321");
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();

  await page.goto("/account");
  const upcoming = page.getByRole("region", { name: "Upcoming bookings" });
  await expect(upcoming.getByText("Men's haircut")).toBeVisible();

  await upcoming.getByRole("button", { name: /^Cancel Men's haircut/ }).click();
  await expect(page.getByText("No upcoming bookings.")).toBeVisible();
  const past = page.getByRole("region", { name: "Past and cancelled" });
  await expect(past.getByText("Cancelled", { exact: true })).toBeVisible();
});
