import Link from "next/link";
import { Suspense } from "react";

import { createClient } from "@/server/supabase";

export function SiteHeader() {
  return (
    <header className="border-b">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-6">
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
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const linkClass = "text-sm font-medium underline-offset-4 hover:underline";

  if (!auth) {
    return (
      <Link href="/login" className={linkClass}>
        Sign in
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
    <span className="flex items-center gap-4">
      {isAdmin && (
        <Link href="/admin" className={linkClass}>
          Admin
        </Link>
      )}
      <Link href="/account" className={linkClass}>
        My account
      </Link>
    </span>
  );
}
