import Link from "next/link";
import { Suspense } from "react";

import { getCurrentUserClaims } from "@/server/supabase";

export function SiteHeader() {
  return (
    <header className="border-b">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-4 px-6">
        <Link href="/" className="font-semibold tracking-tight">
          Aurora Studio
          <span className="ml-2 rounded-full border px-2 py-0.5 text-xs font-normal text-muted-foreground">
            Demo
          </span>
        </Link>
        <nav aria-label="Account">
          {/* Session-dependent part is streamed in at request time. */}
          <Suspense fallback={null}>
            <AccountLink />
          </Suspense>
        </nav>
      </div>
    </header>
  );
}

async function AccountLink() {
  const claims = await getCurrentUserClaims();
  const linkClass = "text-sm font-medium underline-offset-4 hover:underline";

  return claims ? (
    <Link href="/account" className={linkClass}>
      My account
    </Link>
  ) : (
    <Link href="/login" className={linkClass}>
      Sign in
    </Link>
  );
}
