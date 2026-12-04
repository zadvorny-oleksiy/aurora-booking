import { expect, type Browser, type Page } from "@playwright/test";

/** Unique values per test run, so reruns never collide with earlier data or rate limits. */
export function uniqueId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * A browser context that looks like a separate visitor: its own cookies and its own client IP
 * (the app rate-limits by IP; locally there is no proxy, so x-forwarded-for comes from the client).
 */
export async function newVisitor(browser: Browser, options: { locale?: string } = {}) {
  const ip = `10.${rand()}.${rand()}.${rand()}`;
  const context = await browser.newContext({
    extraHTTPHeaders: { "x-forwarded-for": ip },
    // The browser language (Accept-Language) picks the site language on the first visit.
    locale: options.locale ?? "en-GB",
  });
  return context.newPage();
}

function rand() {
  return Math.floor(Math.random() * 254) + 1;
}

/**
 * Opens the date step and clicks dates, starting from TOMORROW (today may have only a few slots
 * left), until a day with free times is shown.
 */
export async function openFirstDayWithFreeTimes(page: Page, path: string) {
  await page.goto(path);
  const dates = page.getByRole("navigation", { name: "Choose a date" }).getByRole("link");
  // The date step is streamed in; wait until it is there before reading it.
  await expect(page.getByText(/Free times on|No free times on/)).toBeVisible();
  const count = await dates.count();
  for (let i = 1; i < count; i++) {
    await dates.nth(i).click();
    await expect(dates.nth(i)).toHaveAttribute("aria-current", "date");
    await expect(page.getByText(/Free times on|No free times on/)).toBeVisible();
    if ((await timeRadios(page).count()) > 0) return;
  }
  throw new Error("No free times in the visible calendar");
}

/** The time radios only (the payment choice is a radio group too). */
function timeRadios(page: Page) {
  return page.locator('input[type=radio][name="startsAt"]');
}

export async function fillDetails(page: Page, id: string) {
  await page.getByLabel("Full name").fill(`E2E Customer ${id}`);
  await page.getByLabel("Email").fill(`e2e-${id}@example.com`);
  await page.getByLabel("Phone").fill("+380 44 123 4567");
}

/** Picks a time the way a person does: by clicking its visible label (the radio itself is sr-only). */
export async function pickTime(page: Page, which: "first" | "last" | string = "first") {
  const radios = timeRadios(page);
  const radio =
    which === "first"
      ? radios.first()
      : which === "last"
        ? radios.last()
        : page.locator(`input[type=radio][value="${which}"]`);
  const value = await radio.getAttribute("value");
  await page.locator("label", { has: page.locator(`input[value="${value}"]`) }).click();
  await expect(radio).toBeChecked();
  return value!;
}
