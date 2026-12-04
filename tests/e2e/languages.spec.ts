import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import { newVisitor, pickTime, uniqueId } from "./helpers";
import { waitForEmail } from "./mailpit";

/** The site in two languages: /en/… and /uk/…, picked from the browser and remembered. */

const service = createClient(process.env.E2E_SUPABASE_URL!, process.env.E2E_SUPABASE_SECRET_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const BROWS = "00000000-0000-4000-8000-000000000106";

test("a Ukrainian browser gets the Ukrainian site, and the choice is remembered", async ({
  browser,
}) => {
  const page = await newVisitor(browser, { locale: "uk-UA" });
  await page.goto("/");
  await expect(page).toHaveURL(/\/uk$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "uk");
  await expect(page.getByText("Демо для портфоліо — не справжній бізнес")).toBeVisible();
  await expect(page.getByText("Корекція брів")).toBeVisible();
  await expect(page.getByText("30 хв · 18,00 €")).toBeVisible();

  // Switching keeps the page and its query string.
  await page.goto(`/uk/book?service=${BROWS}`);
  await expect(page.getByRole("heading", { name: "Оберіть майстра" })).toBeVisible();
  await page.getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL(new RegExp(`/en/book\\?service=${BROWS}$`));
  await expect(page.getByRole("heading", { name: "Choose a specialist" })).toBeVisible();

  // A link without a language (e.g. from an old email) now opens in English: the last choice.
  await page.goto("/book");
  await expect(page).toHaveURL(/\/en\/book$/);
});

test("a booking made in Ukrainian gets Ukrainian pages and emails", async ({ browser }) => {
  const page = await newVisitor(browser, { locale: "uk-UA" });
  const id = uniqueId();
  const email = `e2e-uk-${id}@example.com`;

  await page.goto(`/uk/book?service=${BROWS}&staff=any`);
  const dates = page.getByRole("navigation", { name: "Оберіть дату" }).getByRole("link");
  await expect(page.getByText(/Вільний час|вільного часу немає/)).toBeVisible();
  for (let i = 1; (await page.locator('input[name="startsAt"]').count()) === 0; i++) {
    await dates.nth(i).click();
    await expect(dates.nth(i)).toHaveAttribute("aria-current", "date");
  }

  // Validation messages come in Ukrainian too.
  await page.getByRole("button", { name: "Підтвердити запис" }).click();
  await expect(page.getByText("Оберіть час.")).toBeVisible();
  await expect(page.getByText("Введіть ім'я.")).toBeVisible();

  await pickTime(page);
  await page.getByLabel("Ім'я та прізвище").fill(`E2E Клієнт ${id}`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Телефон").fill("+380 44 123 4567");
  await page.getByRole("button", { name: "Підтвердити запис" }).click();

  await expect(page.getByRole("heading", { name: "Запис підтверджено" })).toBeVisible();
  await expect(page).toHaveURL(/\/uk\/book\/confirmed\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("definition").filter({ hasText: "Корекція брів" })).toBeVisible();

  const text = await waitForEmail(email, /^Запис підтверджено: Корекція брів/);
  expect(text).toContain("/uk/manage/");

  const { data } = await service.from("bookings").select("locale").eq("customer_email", email);
  expect(data).toEqual([{ locale: "uk" }]);
});
