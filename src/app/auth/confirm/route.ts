import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { safeRedirectPath } from "@/lib/safe-redirect";
import { createClient } from "@/server/supabase";

const otpType = z.enum(["signup", "invite", "magiclink", "recovery", "email_change", "email"]);

/**
 * Landing point for links in Supabase auth emails (sign-up confirmation etc.).
 * Supports both link formats:
 *   - ?token_hash=…&type=…  (custom email template; works on any device)
 *   - ?code=…               (default PKCE flow; must be opened in the same browser)
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const next = safeRedirectPath(searchParams.get("next"));
  const supabase = await createClient();

  let ok = false;
  const tokenHash = searchParams.get("token_hash");
  const type = otpType.safeParse(searchParams.get("type"));
  const code = searchParams.get("code");

  if (tokenHash && type.success) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: type.data });
    ok = !error;
  } else if (code) {
    const flowId = searchParams.get("sb_flow_id");
    const { error } = await supabase.auth.exchangeCodeForSession(
      code,
      flowId ? { flowId } : undefined,
    );
    ok = !error;
  }

  if (ok) return NextResponse.redirect(new URL(next, origin));
  return NextResponse.redirect(new URL("/login?error=confirmation_failed", origin));
}
