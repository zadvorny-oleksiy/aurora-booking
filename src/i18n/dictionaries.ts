import type { Locale } from "./config";
import { en, type Dictionary } from "./en";
import { uk } from "./uk";

export type { Dictionary };

/** All texts of the site in one language. */
export function getDictionary(locale: Locale): Dictionary {
  return locale === "uk" ? uk : en;
}

type ValidationKey = keyof Dictionary["v"];

/** A validation message key from a Zod schema ("nameRequired") in the given language. */
export function validationMessage(t: Dictionary, key: string) {
  return key in t.v ? t.v[key as ValidationKey] : key;
}

/** Zod's field errors with every message key translated. */
export function translateFieldErrors(
  t: Dictionary,
  fieldErrors: Record<string, string[] | undefined>,
): Record<string, string[] | undefined> {
  return Object.fromEntries(
    Object.entries(fieldErrors).map(([field, keys]) => [
      field,
      keys?.map((key) => validationMessage(t, key)),
    ]),
  );
}
