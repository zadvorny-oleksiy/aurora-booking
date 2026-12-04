import type { Metadata } from "next";
import Link from "@/components/locale-link";
import { Suspense } from "react";

import { AdminNav } from "@/components/admin/admin-nav";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { getT } from "@/i18n/server";
import { getAdminContext } from "@/server/admin";

export async function generateMetadata({
  params,
}: LayoutProps<"/[lang]/admin">): Promise<Metadata> {
  const { lang } = await params;
  const { admin } = getDictionary(isLocale(lang) ? lang : "en");
  return {
    title: { default: admin.metaTitle, template: `%s · ${admin.metaTitle} · Aurora Studio` },
    robots: { index: false, follow: false },
  };
}

export default async function AdminLayout({ children }: LayoutProps<"/[lang]/admin">) {
  const { t } = await getT();
  return (
    <div className="mx-auto grid w-full max-w-6xl flex-1 content-start gap-6 px-4 py-8 sm:px-6">
      <Suspense fallback={<p className="text-muted-foreground">{t.common.loading}</p>}>
        <AdminGate>{children}</AdminGate>
      </Suspense>
    </div>
  );
}

async function AdminGate({ children }: { children: React.ReactNode }) {
  const context = await getAdminContext();
  const { t } = await getT();

  if (!context) {
    return (
      <main className="grid max-w-xl gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">{t.admin.areaTitle}</h1>
        <p className="text-muted-foreground">
          {t.admin.noAccess}{" "}
          <Link href="/login" className="text-foreground underline underline-offset-4">
            {t.admin.signInPage}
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
          {t.admin.demoNote}
        </p>
      )}
      <AdminNav
        label={t.admin.nav.label}
        links={[
          { href: "/admin", label: t.admin.nav.dashboard },
          { href: "/admin/calendar", label: t.admin.nav.calendar },
          { href: "/admin/analytics", label: t.admin.nav.analytics },
          { href: "/admin/bookings/new", label: t.admin.nav.newBooking },
          { href: "/admin/services", label: t.admin.nav.services },
          { href: "/admin/staff", label: t.admin.nav.staff },
        ]}
      />
      <main className="grid content-start gap-6">{children}</main>
    </>
  );
}
