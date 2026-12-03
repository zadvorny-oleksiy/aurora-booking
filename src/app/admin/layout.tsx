import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AdminNav } from "@/components/admin/admin-nav";
import { getAdminContext } from "@/server/admin";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin · Aurora Studio" },
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="mx-auto grid w-full max-w-6xl flex-1 content-start gap-6 px-4 py-8 sm:px-6">
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <AdminGate>{children}</AdminGate>
      </Suspense>
    </div>
  );
}

async function AdminGate({ children }: { children: React.ReactNode }) {
  const context = await getAdminContext();

  if (!context) {
    return (
      <main className="grid max-w-xl gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">Admin area</h1>
        <p className="text-muted-foreground">
          Your account does not have access to the admin panel. To look around, sign in with the
          demo admin account on the{" "}
          <Link href="/login" className="text-foreground underline underline-offset-4">
            sign-in page
          </Link>
          .
        </p>
      </main>
    );
  }

  return (
    <>
      {!context.canWrite && (
        <p
          role="note"
          className="rounded-lg border border-dashed bg-muted/50 px-4 py-3 text-sm text-muted-foreground"
        >
          You are signed in as the <strong className="text-foreground">demo admin</strong>: you can
          look at everything, but nothing can be changed. Demo data resets every night.
        </p>
      )}
      <AdminNav />
      <main className="grid content-start gap-6">{children}</main>
    </>
  );
}
