import "server-only";

import { createClient } from "@supabase/supabase-js";

import { getSupabaseEnv } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Supabase client with the SECRET key: bypasses Row Level Security.
 *
 * Use it only for narrowly scoped tasks that RLS cannot express, after the server has validated
 * the input — and say why at the call site. Never import it into client components.
 */
export function createAdminClient() {
  const { supabaseUrl } = getSupabaseEnv();
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!secretKey) {
    throw new Error(
      "SUPABASE_SECRET_KEY is not set (see .env.example). It is needed for bookings.",
    );
  }
  return createClient<Database>(supabaseUrl, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
