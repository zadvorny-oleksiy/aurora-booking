import "server-only";

import { unstable_rethrow } from "next/navigation";

import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import { apiErrorBody, apiErrorStatus, pickLocale, type ApiErrorCode } from "@/lib/api/request";

/** JSON success response. API answers are per user or per moment, so they are never cached by a CDN. */
export function ok(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function fail(
  code: ApiErrorCode,
  message: string,
  fields?: Record<string, string[] | undefined>,
) {
  return Response.json(apiErrorBody(code, message, fields), {
    status: apiErrorStatus[code],
    headers: { "Cache-Control": "no-store" },
  });
}

/** Language and texts for this request (`?lang=` or Accept-Language). */
export function requestT(request: Request): { locale: Locale; t: Dictionary } {
  const locale = pickLocale(
    new URL(request.url).searchParams.get("lang"),
    request.headers.get("accept-language"),
  );
  return { locale, t: getDictionary(locale) };
}

/** Reads a JSON body; null if it is missing or not valid JSON. */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

/**
 * Wraps a route handler: an unexpected error is logged and answered with a generic 500, so stack
 * traces and database messages never reach the client. Next.js's own control-flow errors (e.g. "this
 * route is dynamic, stop prerendering") are passed through untouched.
 */
export function handle<Args extends unknown[]>(
  name: string,
  handler: (...args: Args) => Promise<Response>,
) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (error) {
      unstable_rethrow(error);
      console.error(`[api] ${name}:`, error);
      return fail("internal", "Something went wrong. Please try again.");
    }
  };
}
