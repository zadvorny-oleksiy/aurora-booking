import { expect, test } from "@playwright/test";

import { fillDetails, newVisitor, openFirstDayWithFreeTimes, pickTime, uniqueId } from "./helpers";

const BROW_SHAPING = "00000000-0000-4000-8000-000000000106";

async function bookAndPayOnline(browser: Parameters<typeof newVisitor>[0]) {
  const page = await newVisitor(browser);
  await openFirstDayWithFreeTimes(page, `/book?service=${BROW_SHAPING}&staff=any`);
  await pickTime(page, "last");
  await fillDetails(page, uniqueId());
  await page.getByText("Pay online now").click();
  await page.getByRole("button", { name: "Confirm booking" }).click();

  await expect(page.getByRole("heading", { name: "Pay Aurora Studio" })).toBeVisible();
  await expect(page).toHaveURL(/\/pay\/mock\/mock_[\w-]{32}$/);
  return page;
}

test("pay online on the demo payment page", async ({ browser }) => {
  const page = await bookAndPayOnline(browser);
  const checkoutUrl = page.url();
  await page.getByRole("button", { name: "Pay €18.00" }).click();

  await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();
  await expect(page.getByText("€18.00, paid online")).toBeVisible();

  // The checkout cannot be paid (or abandoned) twice.
  await page.goto(checkoutUrl);
  await expect(page.getByText("This payment is complete.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Pay/ })).toHaveCount(0);
});

test("giving up on the payment keeps the booking, to pay at the salon", async ({ browser }) => {
  const page = await bookAndPayOnline(browser);
  await page.getByRole("button", { name: "Cancel and pay at the salon" }).click();

  await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();
  await expect(page.getByText("online payment not completed, pay at the salon")).toBeVisible();
});

test("paying at the salon is the default", async ({ browser }) => {
  const page = await newVisitor(browser);
  await openFirstDayWithFreeTimes(page, `/book?service=${BROW_SHAPING}&staff=any`);
  await expect(page.getByRole("radio", { name: /Pay at the salon/ })).toBeChecked();
});

test("a made-up checkout link shows nothing", async ({ browser }) => {
  const page = await newVisitor(browser);
  await page.goto(`/pay/mock/mock_${"A".repeat(32)}`);
  await expect(page.getByText("This page could not be found.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Pay/ })).toHaveCount(0);
});
