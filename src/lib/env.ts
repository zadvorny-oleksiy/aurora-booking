import { z } from "zod";

// Public (browser-safe) configuration. NEXT_PUBLIC_* values must be referenced literally
// so Next.js can inline them into the client bundle.
const publicEnvSchema = z.object({
  supabaseUrl: z.url(),
  supabasePublishableKey: z.string().min(1),
});

export function getSupabaseEnv() {
  const parsed = publicEnvSchema.safeParse({
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    supabasePublishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });

  if (!parsed.success) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and " +
        "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local (see .env.example).",
    );
  }

  return parsed.data;
}

export function getSiteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

/** IANA time zone of the salon (SALON_TIMEZONE). All times are stored in UTC and shown in this zone. */
export function getSalonTimeZone() {
  const timeZone = process.env.SALON_TIMEZONE ?? "Europe/Kyiv";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
  } catch {
    throw new Error(`SALON_TIMEZONE is not a valid IANA time zone: ${timeZone}`);
  }
  return timeZone;
}
