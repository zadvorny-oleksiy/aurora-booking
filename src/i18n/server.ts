import "server-only";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { lang } from "next/root-params";
import { redirect } from "next/navigation";

import { defaultLocale, isLocale, LOCALE_COOKIE, localePath, locales, type Locale } from "./config";
import { getDictionary } from "./dictionaries";

/** Language of the page being rendered, from the URL (/uk/…). Server Components only. */
export async function getLocale(): Promise<Locale> {
  const value = await lang();
  return isLocale(value) ? value : defaultLocale;
}

/** The page's language and its texts. Server Components only. */
export async function getT() {
  const locale = await getLocale();
  return { locale, t: getDictionary(locale) };
}

/**
 * Language of the current request for code that cannot read the URL's language (server actions,
 * shared server code): the cookie the proxy keeps in step with the page the request comes from.
 */
export async function getRequestLocale(): Promise<Locale> {
  const value = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : defaultLocale;
}

/** The request's language and its texts (server actions, shared server code). */
export async function getRequestT() {
  const locale = await getRequestLocale();
  return { locale, t: getDictionary(locale) };
}

/** redirect() to a site path in the visitor's language: "/account" → "/uk/account". */
export async function redirectTo(path: string): Promise<never> {
  redirect(localePath(await getRequestLocale(), path));
}

/** revalidatePath() for a site path in every language: "/account" → "/en/account", "/uk/account". */
export function revalidateLocalized(path: string, type?: "layout" | "page") {
  for (const locale of locales) revalidatePath(localePath(locale, path), type);
}
