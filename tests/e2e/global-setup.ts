import { execFileSync } from "node:child_process";

import { createClient } from "@supabase/supabase-js";

/**
 * Prepares the LOCAL Supabase stack for end-to-end tests:
 * 1. restores the demo data (fresh schedule, no leftover bookings or rate-limit hits);
 * 2. makes sure the admin and demo-admin test users exist with the expected roles.
 * Roles are set with SQL on purpose: the API cannot change them (column privilege).
 */
export default async function globalSetup() {
  const env = requiredEnv([
    "E2E_SUPABASE_URL",
    "E2E_SUPABASE_SECRET_KEY",
    "E2E_ADMIN_EMAIL",
    "E2E_ADMIN_PASSWORD",
    "DEMO_ADMIN_EMAIL",
    "DEMO_ADMIN_PASSWORD",
  ]);
  if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(env.E2E_SUPABASE_URL)) {
    throw new Error("E2E tests must run against the local Supabase stack, not the cloud.");
  }

  sql("select private.reset_demo_data();");

  const admin = createClient(env.E2E_SUPABASE_URL, env.E2E_SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  for (const [email, password, role] of [
    [env.E2E_ADMIN_EMAIL, env.E2E_ADMIN_PASSWORD, "admin"],
    [env.DEMO_ADMIN_EMAIL, env.DEMO_ADMIN_PASSWORD, "demo_admin"],
  ] as const) {
    const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error && error.code !== "email_exists") throw error;
    sql(
      `update public.profiles set role = '${role}' where id = (select id from auth.users where email = '${email}');`,
    );
  }
}

function requiredEnv<K extends string>(keys: K[]): Record<K, string> {
  const missing = keys.filter((key) => !process.env[key]);
  if (missing.length) throw new Error(`Missing env vars for e2e tests: ${missing.join(", ")}`);
  return Object.fromEntries(keys.map((key) => [key, process.env[key]!])) as Record<K, string>;
}

function sql(query: string) {
  execFileSync("npx", ["supabase", "db", "query", query], { stdio: "pipe" });
}
