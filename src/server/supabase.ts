import "server-only";

import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";

import { getSupabaseEnv } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 * Acts as the signed-in user (publishable key + session cookie), so RLS applies.
 * Create a new client per request — never share one between requests.
 */
export async function createClient() {
  const cookieStore = await cookies();
  // The auth client reads the clock (session expiry) as soon as it is created; tell Next.js this
  // is request-time work so it is never evaluated while prerendering.
  await io();
  const { supabaseUrl, supabasePublishableKey } = getSupabaseEnv();

  return createServerClient<Database>(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Components cannot set cookies. That's fine: the proxy refreshes the session.
        }
      },
    },
  });
}

/** Returns the verified JWT claims of the current user, or null for guests. */
export async function getCurrentUserClaims() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data) return null;
  return data.claims;
}
