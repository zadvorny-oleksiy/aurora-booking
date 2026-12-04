import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { parseBearer } from "@/lib/api/request";
import { getSupabaseEnv } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";

export type ApiCaller =
  | { kind: "guest" }
  | { kind: "user"; userId: string; supabase: SupabaseClient<Database> }
  | { kind: "invalid" };

/**
 * Who is calling the API. The mobile app sends the Supabase access token as
 * `Authorization: Bearer <token>`; there are no cookies.
 *
 * - no header → guest;
 * - a valid token → the user, with a Supabase client that acts AS that user, so Row Level Security
 *   applies to every query made with it;
 * - a header with a bad or expired token → invalid (the endpoint answers 401, and the app refreshes
 *   the session), never silently a guest.
 */
export async function getApiCaller(request: Request): Promise<ApiCaller> {
  const header = request.headers.get("authorization");
  if (!header) return { kind: "guest" };
  const token = parseBearer(header);
  if (!token) return { kind: "invalid" };

  const { supabaseUrl, supabasePublishableKey } = getSupabaseEnv();
  const supabase = createClient<Database>(supabaseUrl, supabasePublishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  // Verifies the signature and expiry of the token.
  const { data, error } = await supabase.auth.getClaims(token);
  if (error || !data?.claims.sub) return { kind: "invalid" };
  return { kind: "user", userId: data.claims.sub, supabase };
}

/** The signed-in user, or null when the request has no valid Bearer token (answer 401). */
export async function requireUser(request: Request) {
  const caller = await getApiCaller(request);
  return caller.kind === "user" ? caller : null;
}
