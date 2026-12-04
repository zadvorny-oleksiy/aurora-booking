import type { Metadata } from "next";

import { defaultLocale, isLocale } from "./config";
import { getDictionary, type Dictionary } from "./dictionaries";

/**
 * A page's generateMetadata with a translated title:
 * `export const generateMetadata = titleIn((t) => t.book.title);`
 */
export function titleIn(pick: (t: Dictionary) => string, extra: Metadata = {}) {
  return async ({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> => {
    const { lang } = await params;
    return { ...extra, title: pick(getDictionary(isLocale(lang) ? lang : defaultLocale)) };
  };
}
