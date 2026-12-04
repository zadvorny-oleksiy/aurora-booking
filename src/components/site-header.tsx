import Link from "@/components/locale-link";
import { Suspense } from "react";

import { LanguageSwitcher, LanguageSwitcherFallback } from "@/components/language-switcher";
import { getT } from "@/i18n/server";
import { createClient } from "@/server/supabase";

export async function SiteHeader() {
  const { locale, t } = await getT();
  return (
    <header className="border-b">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="font-semibold tracking-tight whitespace-nowrap">
          Aurora Studio
          <span className="ml-1.5 rounded-full border px-1.5 py-0.5 text-xs font-normal text-muted-foreground sm:ml-2 sm:px-2">
            {t.common.demoBadge}
          </span>
        </Link>
        <div className="flex items-center gap-3 sm:gap-4">
          <nav aria-label={t.account.title}>
            {/* Session-dependent part is streamed in at request time. */}
            <Suspense fallback={null}>
              <AccountLink />
            </Suspense>
          </nav>
          {/* Reads the current URL, so it streams in; the fallback links to the other home page. */}
          <Suspense fallback={<LanguageSwitcherFallback current={locale} />}>
            <LanguageSwitcher />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

async function AccountLink() {
  const { t } = await getT();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const linkClass = "text-sm font-medium whitespace-nowrap underline-offset-4 hover:underline";

  if (!auth) {
    return (
      <Link href="/login" className={linkClass}>
        {t.common.signIn}
      </Link>
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", auth.claims.sub)
    .maybeSingle();
  const isAdmin = profile?.role === "admin" || profile?.role === "demo_admin";

  return (
    <span className="flex items-center gap-3 sm:gap-4">
      {isAdmin && (
        <Link href="/admin" className={linkClass}>
          {t.common.admin}
        </Link>
      )}
      <Link href="/account" className={linkClass}>
        {t.common.myAccount}
      </Link>
    </span>
  );
}
