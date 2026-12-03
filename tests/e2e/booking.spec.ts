import { expect, test } from "@playwright/test";

import { fillDetails, newVisitor, openFirstDayWithFreeTimes, pickTime, uniqueId } from "./helpers";

const WOMENS_HAIRCUT = "00000000-0000-4000-8000-000000000101";
const OLIVIA = "00000000-0000-4000-8000-000000000201";

test("a guest books an appointment in three steps", async ({ browser }) => {
  const page = await newVisitor(browser);
  await page.goto("/");
  await expect(page.getByText("Portfolio demo — not a real business")).toBeVisible();

  await page.getByRole("link", { name: "Book now" }).click();
  await expect(page.getByRole("heading", { name: "Choose a service" })).toBeVisible();
  await page.getByRole("link", { name: /Women's haircut/ }).click();
  await expect(page.getByRole("heading", { name: "Choose a specialist" })).toBeVisible();
  await page.getByRole("link", { name: /Any available specialist/ }).click();
  await expect(page.getByRole("heading", { name: "Choose a date and time" })).toBeVisible();

  await openFirstDayWithFreeTimes(page, page.url());
  await pickTime(page);
  await fillDetails(page, uniqueId());
  await page.getByRole("button", { name: "Confirm booking" }).click();

  await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();
  await expect(page.getByRole("definition").filter({ hasText: "Women's haircut" })).toBeVisible();
  await expect(page).toHaveURL(/\/book\/confirmed\/[0-9a-f-]{36}$/);
});

test("shows validation errors next to the fields", async ({ browser }) => {
  const page = await newVisitor(browser);
  await openFirstDayWithFreeTimes(page, `/book?service=${WOMENS_HAIRCUT}&staff=any`);
  await page.getByLabel("Email").fill("not-an-email");
  await page.getByRole("button", { name: "Confirm booking" }).click();

  await expect(page.getByText("Choose a time.")).toBeVisible();
  await expect(page.getByText("Enter your name.")).toBeVisible();
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
});

test("the same slot cannot be booked twice", async ({ browser }) => {
  const path = `/book?service=${WOMENS_HAIRCUT}&staff=${OLIVIA}`;
  const first = await newVisitor(browser);
  const second = await newVisitor(browser);

  // Both visitors open the same day and pick the same time…
  await openFirstDayWithFreeTimes(first, path);
  await second.goto(first.url());
  const time = await pickTime(first, "last");
  await pickTime(second, time);
  await fillDetails(first, uniqueId());
  await fillDetails(second, uniqueId());

  // …the first one gets it, the second one is told it is taken.
  await first.getByRole("button", { name: "Confirm booking" }).click();
  await expect(first.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();

  await second.getByRole("button", { name: "Confirm booking" }).click();
  await expect(second.getByText(/this time has just been taken/)).toBeVisible();
  await expect(second.locator(`input[type=radio][value="${time}"]`)).toHaveCount(0);
});

test("too many bookings from one email address are blocked", async ({ browser }) => {
  const page = await newVisitor(browser);
  const id = uniqueId();
  // Manicure with Sofia: a different service and specialist from the tests above.
  const path = `/book?service=00000000-0000-4000-8000-000000000105&staff=any`;

  // The limit is 3 bookings per email per hour (bookingRules.rateLimit.perEmail).
  for (let i = 0; i < 3; i++) {
    await openFirstDayWithFreeTimes(page, path);
    await pickTime(page);
    await fillDetails(page, id);
    await page.getByRole("button", { name: "Confirm booking" }).click();
    await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();
  }

  await openFirstDayWithFreeTimes(page, path);
  await pickTime(page);
  await fillDetails(page, id);
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByText(/Too many booking attempts/)).toBeVisible();
});
