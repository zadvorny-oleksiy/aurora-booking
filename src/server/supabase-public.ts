import "server-only";

import { createClient } from "@supabase/supabase-js";

import { getSupabaseEnv } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Supabase client WITHOUT the user's session: always acts as a guest (anon role, RLS applies).
 * For public data that is the same for everyone (catalogue, free slots), so it does not read
 * cookies and can be used inside cached functions.
 */
export function createPublicClient() {
  const { supabaseUrl, supabasePublishableKey } = getSupabaseEnv();
  return createClient<Database>(supabaseUrl, supabasePublishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
