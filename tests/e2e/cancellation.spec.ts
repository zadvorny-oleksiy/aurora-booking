import { expect, test } from "@playwright/test";

import { fillDetails, newVisitor, openFirstDayWithFreeTimes, pickTime, uniqueId } from "./helpers";
import { waitForEmail } from "./mailpit";

// Brow shaping with Sofia: a service the other test files do not use.
const BROWS = "/book?service=00000000-0000-4000-8000-000000000106&staff=any";

test("book → receive the email → cancel with the link (once)", async ({ browser }) => {
  const page = await newVisitor(browser);
  const id = uniqueId();

  await openFirstDayWithFreeTimes(page, BROWS);
  await pickTime(page);
  await fillDetails(page, id);
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();

  const email = await waitForEmail(`e2e-${id}@example.com`, /^Booking confirmed: Brow shaping/);
  expect(email).toContain("Specialist: Sofia Kim");
  const cancelUrl = /https?:\/\/\S+\/manage\/[A-Za-z0-9_-]{43}/.exec(email)?.[0];
  expect(cancelUrl).toBeTruthy();

  // Opening the link only shows the booking — it must not cancel by itself.
  await page.goto(cancelUrl!);
  await expect(page.getByRole("definition").filter({ hasText: "Brow shaping" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel booking" }).click();
  await expect(page.getByText("Your booking has been cancelled.")).toBeVisible();
  await waitForEmail(`e2e-${id}@example.com`, /^Booking cancelled: Brow shaping/);

  // The link is single-use.
  await page.goto(cancelUrl!);
  await expect(page.getByText(/not valid or has already been used/)).toBeVisible();
});

test("a made-up cancellation link does not reveal anything", async ({ page }) => {
  await page.goto(`/manage/${"A".repeat(43)}`);
  await expect(page.getByText(/not valid or has already been used/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel booking" })).toHaveCount(0);
});
