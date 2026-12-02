/**
 * Accepts only same-site relative paths (e.g. "/account") for post-login redirects.
 * Blocks open redirects such as "//evil.com" or "https://evil.com".
 */
export function safeRedirectPath(value: unknown, fallback = "/account"): string {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  return value;
}
