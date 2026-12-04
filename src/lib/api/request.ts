import { isLocale, negotiateLocale, type Locale } from "@/i18n/config";

/*
 * Pure helpers for the REST API (/api/v1) used by the mobile app. No Next.js or Supabase imports,
 * so they are easy to unit-test.
 */

/** The token from an `Authorization: Bearer <token>` header; null when the header is missing or malformed. */
export function parseBearer(header: string | null): string | null {
  const match = header?.match(/^Bearer\s+([A-Za-z0-9._~+/=-]+)$/);
  return match ? match[1] : null;
}

/** Response language: `?lang=uk|en` wins, then the Accept-Language header, then English. */
export function pickLocale(langParam: string | null, acceptLanguage: string | null): Locale {
  if (isLocale(langParam)) return langParam;
  return negotiateLocale(undefined, acceptLanguage);
}

/** Client IP for rate limiting. On Vercel, x-forwarded-for is set by the platform, not the client. */
export function clientIpFrom(headers: Headers): string {
  return (
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "unknown"
  );
}

export type ApiErrorCode =
  | "bad_request"
  | "validation_failed"
  | "unauthorized"
  | "not_found"
  | "slot_unavailable"
  | "limit_reached"
  | "rate_limited"
  | "internal";

export const apiErrorStatus: Record<ApiErrorCode, number> = {
  bad_request: 400,
  validation_failed: 400,
  unauthorized: 401,
  not_found: 404,
  slot_unavailable: 409,
  limit_reached: 409,
  rate_limited: 429,
  internal: 500,
};

/** The one error shape every endpoint returns. `fields` maps a field name to its messages. */
export type ApiErrorBody = {
  error: { code: ApiErrorCode; message: string; fields?: Record<string, string[] | undefined> };
};

export function apiErrorBody(
  code: ApiErrorCode,
  message: string,
  fields?: Record<string, string[] | undefined>,
): ApiErrorBody {
  return { error: fields ? { code, message, fields } : { code, message } };
}
