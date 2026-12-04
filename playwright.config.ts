import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against an app connected to the LOCAL Supabase stack (`supabase start`),
 * never against the cloud project. Set E2E_BASE_URL to point at a running app.
 */
export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  // Tests share one database and compete for the same free slots, so they run one at a time.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3001",
    trace: "retain-on-failure",
  },
  projects: [
    // Database security checks and the reminder job talk to the API directly; no browser needed.
    {
      name: "api",
      testMatch: /(security|reminders|telegram|api|push)\.spec\.ts/,
      use: { baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3001" },
    },
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: /(security|reminders|telegram|api|push)\.spec\.ts/,
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"] },
      testIgnore: /(security|reminders|telegram|api|push)\.spec\.ts/,
    },
  ],
});
