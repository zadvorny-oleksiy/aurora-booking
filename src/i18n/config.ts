/** Languages of the site. The URL always starts with one: /en/book, /uk/book. */
export const locales = ["en", "uk"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

/** Remembers the last language the visitor used (set by the proxy, read by server actions). */
export const LOCALE_COOKIE = "NEXT_LOCALE";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

/** The Intl locale for dates and numbers: British English (24-hour clock, day-first) or Ukrainian. */
export function intlLocale(locale: Locale) {
  return locale === "uk" ? "uk-UA" : "en-GB";
}

/** The language a path starts with, if any: "/uk/book" → "uk". */
export function localeOfPath(pathname: string): Locale | null {
  const first = pathname.split("/")[1];
  return isLocale(first) ? first : null;
}

/** Prefixes a site path with the language, unless it already has one: "/book" → "/uk/book". */
export function localePath(locale: Locale, path: string) {
  if (!path.startsWith("/")) return path; // external or relative: leave alone
  if (localeOfPath(path)) return path;
  return path === "/" ? `/${locale}` : `/${locale}${path}`;
}

/** The same page in another language: "/en/book?x=1" → "/uk/book?x=1". */
export function switchLocale(pathname: string, to: Locale) {
  const current = localeOfPath(pathname);
  const rest = current ? pathname.slice(current.length + 1) : pathname;
  return `/${to}${rest === "/" ? "" : rest}`;
}

/**
 * Picks the language for a visitor without one in the URL: the remembered choice, else the first
 * supported language in the browser's Accept-Language (by quality), else English.
 */
export function negotiateLocale(cookie: string | undefined, acceptLanguage: string | null): Locale {
  if (isLocale(cookie)) return cookie;
  const wanted = (acceptLanguage ?? "")
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().toLowerCase().split(";");
      const q = params.find((p) => p.trim().startsWith("q="));
      return { tag, q: q ? Number(q.trim().slice(2)) : 1 };
    })
    .filter((x) => x.tag && x.q > 0)
    .sort((a, b) => b.q - a.q);
  for (const { tag } of wanted) {
    const base = tag.split("-")[0];
    if (isLocale(base)) return base;
  }
  return defaultLocale;
}

/** The Ukrainian text in Ukrainian if there is one, else the English text (services, bios). */
export function localized(locale: Locale, text: string, textUk: string | null) {
  return locale === "uk" && textUk ? textUk : text;
}
