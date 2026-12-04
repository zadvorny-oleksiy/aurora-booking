import { expect, test } from "@playwright/test";

import { newVisitor } from "./helpers";

test("the demo admin sees analytics built from the sample history", async ({ browser }) => {
  const page = await newVisitor(browser);
  await page.goto("/login");
  await page.getByRole("button", { name: "Explore the admin panel (demo)" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();

  await page
    .getByRole("navigation", { name: "Admin" })
    .getByRole("link", { name: "Analytics" })
    .click();
  await expect(page.getByRole("heading", { name: "Analytics" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Last 30 days" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  // The nightly reset creates weeks of history, so every chart has data.
  await expect(page.getByRole("heading", { name: "Revenue per week" })).toBeVisible();
  await expect(page.getByText("No bookings in this period.")).toHaveCount(0);
  const services = page.getByRole("region", { name: "Popular services" });
  await expect(services.getByRole("listitem").filter({ hasText: "Women's haircut" })).toBeVisible();

  // Every chart has a table view with the same numbers.
  await services.getByText("Show as table").click();
  await expect(services.getByRole("table")).toBeVisible();

  // Marks are keyboard-reachable and labelled, so the tooltip is never the only way in.
  const bar = page.getByRole("region", { name: "Revenue per week" }).getByRole("img").first();
  await bar.focus();
  await expect(bar).toHaveAttribute("aria-label", /€/);

  // Switching the period re-scopes everything.
  await page.getByRole("link", { name: "Last 7 days" }).click();
  await expect(page.getByRole("heading", { name: "Revenue per day" })).toBeVisible();
});

test("customers cannot open analytics", async ({ page }) => {
  await page.goto("/admin/analytics");
  await expect(page).toHaveURL(/\/login/);
});
