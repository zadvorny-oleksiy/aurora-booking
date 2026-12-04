import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { LOCALE_COOKIE, localeOfPath, negotiateLocale } from "@/i18n/config";
import { getSupabaseEnv } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";

/** Paths that are not pages and therefore have no language: API routes and auth callbacks. */
const LANGUAGE_FREE = /^\/(api|auth)(\/|$)/;

const ONE_YEAR = 60 * 60 * 24 * 365;

/**
 * 1. Language: every page lives under /en or /uk. A path without one (an old email link, a typed
 *    URL) is redirected to the visitor's language — the remembered choice, else the browser's.
 *    The language of the page being opened is remembered in a cookie, so server actions and
 *    redirects know it too.
 * 2. Session: see below.
 *
 * Keeps the Supabase session fresh: if the access token has expired, it is refreshed
 * here and the new cookies are sent both to the page being rendered and to the browser.
 * Authorization is NOT done here — pages and the database (RLS) check access themselves.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const pathLocale = localeOfPath(pathname);
  const remembered = request.cookies.get(LOCALE_COOKIE)?.value;

  if (!pathLocale && !LANGUAGE_FREE.test(pathname)) {
    const locale = negotiateLocale(remembered, request.headers.get("accept-language"));
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
    url.search = search;
    return NextResponse.redirect(url);
  }
  // The page being rendered (and server actions posted from it) read the cookie: keep it current.
  if (pathLocale && remembered !== pathLocale) request.cookies.set(LOCALE_COOKIE, pathLocale);

  let response = NextResponse.next({ request });
  const { supabaseUrl, supabasePublishableKey } = getSupabaseEnv();

  const supabase = createServerClient<Database>(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        // No-cache headers, so a CDN never serves one user's session cookie to another.
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // Validates the token and refreshes it if needed. Keep this call directly after creating the client.
  await supabase.auth.getClaims();

  if (pathLocale && remembered !== pathLocale) {
    response.cookies.set(LOCALE_COOKIE, pathLocale, {
      path: "/",
      maxAge: ONE_YEAR,
      sameSite: "lax",
    });
  }
  return response;
}

export const config = {
  matcher: [
    // Everything except static assets and images.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
