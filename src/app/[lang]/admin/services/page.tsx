import Link from "@/components/locale-link";

import { buttonVariants } from "@/components/ui/button";
import { localized } from "@/i18n/config";
import { titleIn } from "@/i18n/metadata";
import { getT } from "@/i18n/server";
import { formatDuration, formatPrice } from "@/lib/format";
import { requireAdminArea } from "@/server/admin";

export const generateMetadata = titleIn((t) => t.admin.services.title);

export default async function ServicesPage() {
  const context = await requireAdminArea();
  const { locale, t } = await getT();
  const { data: services, error } = await context.supabase
    .from("services")
    .select("id, name, name_uk, duration_min, price_cents, is_active")
    .order("name");
  if (error) throw error;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">{t.admin.services.title}</h1>
        {context.canWrite && (
          <Link href="/admin/services/new" className={buttonVariants({ size: "lg" })}>
            {t.admin.services.new}
          </Link>
        )}
      </div>
      <ul className="divide-y rounded-lg border">
        {services.map((s) => (
          <li key={s.id}>
            <Link
              href={`/admin/services/${s.id}`}
              className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 p-4 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="font-medium">
                {localized(locale, s.name, s.name_uk)}
                {!s.is_active && (
                  <span className="ml-2 text-sm font-normal text-muted-foreground">
                    {t.admin.inactive}
                  </span>
                )}
              </span>
              <span className="text-sm text-muted-foreground tabular-nums">
                {formatDuration(s.duration_min, locale)} · {formatPrice(s.price_cents, locale)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
