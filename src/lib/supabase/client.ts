import { createBrowserClient } from "@supabase/ssr";

import { getSupabaseEnv } from "@/lib/env";

// Supabase client for Client Components. Uses only the publishable key; access is limited by RLS.
export function createClient() {
  const { supabaseUrl, supabasePublishableKey } = getSupabaseEnv();
  return createBrowserClient(supabaseUrl, supabasePublishableKey);
}
