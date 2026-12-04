import { expect, test, type Page } from "@playwright/test";

import { newVisitor, uniqueId } from "./helpers";

async function signInAsAdmin(page: Page) {
  await page.goto("/login?next=/admin");
  await page.getByLabel("Email").fill(process.env.E2E_ADMIN_EMAIL!);
  await page.getByLabel("Password").fill(process.env.E2E_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}

/** A date next week (salon time is close enough to UTC for picking a day). */
function nextWeek(weekday: number) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 7 + ((weekday - d.getUTCDay() + 7) % 7));
  return d.toISOString().slice(0, 10);
}

test("the demo admin can look around but not change anything", async ({ browser }) => {
  const page = await newVisitor(browser);
  await page.goto("/login");
  await page.getByRole("button", { name: "Explore the admin panel (demo)" }).click();

  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByRole("note")).toContainText("demo admin");
  await expect(page.getByText("Bookings this week")).toBeVisible();

  // Sample bookings are visible, but there is no way to change them.
  await page
    .getByRole("navigation", { name: "Admin" })
    .getByRole("link", { name: "Calendar" })
    .click();
  await expect(page.getByRole("heading", { name: "Calendar" })).toBeVisible();
  await page.locator('main a[href*="/admin/bookings/"]:not([href$="/new"])').first().click();
  await expect(page.getByRole("heading", { name: "Booking", exact: true })).toBeVisible();
  await expect(page.getByLabel("Status", { exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Save status" })).toHaveCount(0);

  await page.goto("/admin/services");
  await expect(page.getByRole("link", { name: "New service" })).toHaveCount(0);
});

test("a customer cannot open the admin panel", async ({ browser }) => {
  const page = await newVisitor(browser);
  const id = uniqueId();
  await page.goto("/signup");
  await page.getByLabel("Full name").fill(`Customer ${id}`);
  await page.getByLabel("Email").fill(`e2e-customer-${id}@example.com`);
  await page.getByLabel("Password").fill(`e2e-${id}-pass`);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "My account" })).toBeVisible();

  await page.goto("/admin");
  await expect(page.getByText("does not have access to the admin panel")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toHaveCount(0);
});

test("an admin manages a service, and customers see the change", async ({ browser }) => {
  const page = await newVisitor(browser);
  const name = `E2E service ${uniqueId()}`;
  await signInAsAdmin(page);

  await page.goto("/admin/services/new");
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Duration (minutes)").fill("40");
  await page.getByLabel("Price (EUR)").fill("12,5");
  await page.getByRole("button", { name: "Create service" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();

  await page.goto("/");
  await expect(page.getByText(name)).toBeVisible();
  await expect(page.getByText("40 min · €12.50")).toBeVisible();

  // Deactivate: the service disappears from the public site.
  await page.goto("/admin/services");
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await page.getByLabel("Active (shown to customers)").uncheck();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await page.goto("/");
  await expect(page.getByText(name)).toHaveCount(0);
});

test("an admin adds a phone booking, the database rejects an overlap, status changes", async ({
  browser,
}, testInfo) => {
  const page = await newVisitor(browser);
  await signInAsAdmin(page);
  const date = nextWeek(6); // Saturday: Marco works 10:00–14:00 and 15:00–19:00
  const id = uniqueId();
  // Each project (desktop/mobile) books its own time, so they do not collide with each other.
  const time = testInfo.project.name === "mobile" ? "17:30" : "16:30";

  const fill = async () => {
    await page.goto("/admin/bookings/new");
    await page.getByLabel("Service").selectOption({ label: "Men's haircut (30 min)" });
    await page.getByLabel("Specialist").selectOption({ label: "Marco Silva" });
    await page.getByLabel("Date").fill(date);
    await page.getByLabel("Start time").fill(time);
    await page.getByLabel("Customer name").fill(`Phone ${id}`);
    await page.getByLabel("Customer email").fill(`e2e-phone-${id}@example.com`);
    await page.getByLabel("Customer phone").fill("+380 44 000 1122");
    await page.getByRole("button", { name: "Create booking" }).click();
  };

  await fill();
  await expect(page.getByRole("heading", { name: "Booking", exact: true })).toBeVisible();
  await expect(page.getByText(`Phone ${id}`)).toBeVisible();
  await expect(page.getByText(new RegExp(`^${time}–`))).toBeVisible();

  await page.getByLabel("Status", { exact: true }).selectOption("completed");
  await page.getByRole("button", { name: "Save status" }).click();
  await expect(page.getByText("Status saved.")).toBeVisible();
  await expect(page.getByText("Completed", { exact: true }).first()).toBeVisible();

  // Same specialist, same time: rejected by the exclusion constraint.
  await fill();
  await expect(page.getByText("already has a booking at that time")).toBeVisible();
});

test("an admin edits working hours; invalid hours are rejected", async ({ browser }) => {
  const page = await newVisitor(browser);
  await signInAsAdmin(page);
  await page.goto("/admin/staff");
  await page.getByRole("link", { name: /Sofia Kim/ }).click();

  await page.getByLabel("Sunday, interval 1, start").fill("12:00");
  await page.getByLabel("Sunday, interval 1, end").fill("10:00");
  await page.getByRole("button", { name: "Save working hours" }).click();
  await expect(page.getByText("The end time must be after the start time.")).toBeVisible();

  await page.getByLabel("Sunday, interval 1, start").fill("10:00");
  await page.getByLabel("Sunday, interval 1, end").fill("14:00");
  await page.getByRole("button", { name: "Save working hours" }).click();
  await expect(page.getByText("Working hours saved.")).toBeVisible();
});
