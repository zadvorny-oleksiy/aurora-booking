"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { localeOfPath } from "@/i18n/config";
import { cn } from "@/lib/utils";

/** Admin sections. `href` is without the language ("/admin/calendar"); labels come translated. */
export function AdminNav({
  label,
  links,
}: {
  label: string;
  links: { href: string; label: string }[];
}) {
  const fullPath = usePathname();
  // "/uk/admin/staff" → "/admin/staff"
  const locale = localeOfPath(fullPath);
  const pathname = locale ? fullPath.slice(locale.length + 1) || "/" : fullPath;
  return (
    <nav aria-label={label} className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
      {links.map(({ href, label }) => {
        const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={locale ? `/${locale}${href}` : href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
              active && "bg-muted",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
