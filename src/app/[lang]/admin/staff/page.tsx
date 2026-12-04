import Link from "@/components/locale-link";

import { buttonVariants } from "@/components/ui/button";
import { localized } from "@/i18n/config";
import { titleIn } from "@/i18n/metadata";
import { getT } from "@/i18n/server";
import { requireAdminArea } from "@/server/admin";

export const generateMetadata = titleIn((t) => t.admin.staff.title);

export default async function StaffPage() {
  const context = await requireAdminArea();
  const { locale, t } = await getT();
  const { data: staff, error } = await context.supabase
    .from("staff")
    .select("id, name, bio, is_active, staff_services(services(name, name_uk))")
    .order("name");
  if (error) throw error;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">{t.admin.staff.title}</h1>
        {context.canWrite && (
          <Link href="/admin/staff/new" className={buttonVariants({ size: "lg" })}>
            {t.admin.staff.new}
          </Link>
        )}
      </div>
      <ul className="divide-y rounded-lg border">
        {staff.map((member) => (
          <li key={member.id}>
            <Link
              href={`/admin/staff/${member.id}`}
              className="grid gap-1 p-4 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="font-medium">
                {member.name}
                {!member.is_active && (
                  <span className="ml-2 text-sm font-normal text-muted-foreground">
                    {t.admin.inactive}
                  </span>
                )}
              </span>
              <span className="text-sm text-muted-foreground">
                {member.staff_services
                  .map((s) => localized(locale, s.services.name, s.services.name_uk))
                  .join(", ") || t.admin.staff.noServices}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
