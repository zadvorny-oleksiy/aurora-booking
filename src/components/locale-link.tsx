import NextLink from "next/link";
import type { ComponentProps } from "react";

import { localePath } from "@/i18n/config";
import { getLocale } from "@/i18n/server";

/**
 * next/link that keeps the visitor in their language: "/book" becomes "/uk/book" on Ukrainian
 * pages. Paths that already carry a language, and external URLs, are left as they are.
 * A Server Component (the language comes from the URL's root segment); client components get
 * ready-made hrefs from the server instead.
 */
export default async function Link({ href, ...props }: ComponentProps<typeof NextLink>) {
  const locale = await getLocale();
  return <NextLink href={typeof href === "string" ? localePath(locale, href) : href} {...props} />;
}
