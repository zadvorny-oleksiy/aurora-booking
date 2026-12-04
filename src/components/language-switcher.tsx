"use client";

import { usePathname } from "next/navigation";
import type { MouseEvent } from "react";

import { localeOfPath, switchLocale, type Locale } from "@/i18n/config";

const other: Record<Locale, Locale> = { en: "uk", uk: "en" };
const labels: Record<Locale, { short: string; name: string }> = {
  en: { short: "EN", name: "English" },
  uk: { short: "UA", name: "Українська" },
};

/**
 * Link to the same page in the other language. A plain link (full page load), because the language
 * is the root of the layout. The query string (chosen service, date…) is kept.
 */
export function LanguageSwitcher() {
  const pathname = usePathname();
  const current = localeOfPath(pathname) ?? "en";
  const target = other[current];
  const href = switchLocale(pathname, target);

  return (
    <SwitchLink
      href={href}
      target={target}
      onClick={(event) => {
        event.preventDefault();
        window.location.assign(href + window.location.search);
      }}
    />
  );
}

/** Shown until the current URL is known: a link to the other language's home page. */
export function LanguageSwitcherFallback({ current }: { current: Locale }) {
  return <SwitchLink href={`/${other[current]}`} target={other[current]} />;
}

function SwitchLink({
  href,
  target,
  onClick,
}: {
  href: string;
  target: Locale;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <a
      href={href}
      hrefLang={target}
      lang={target}
      onClick={onClick}
      className="rounded-md border px-2 py-1 text-xs font-medium hover:bg-muted"
    >
      <span aria-hidden="true">{labels[target].short}</span>
      <span className="sr-only">{labels[target].name}</span>
    </a>
  );
}
