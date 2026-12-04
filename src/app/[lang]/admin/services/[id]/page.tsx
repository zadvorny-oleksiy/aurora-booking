import Link from "@/components/locale-link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { ActionForm } from "@/components/admin/action-form";
import { localized } from "@/i18n/config";
import { titleIn } from "@/i18n/metadata";
import { getT } from "@/i18n/server";
import { requireAdminArea } from "@/server/admin";

import { deleteService, updateService } from "../actions";
import { ServiceFields } from "../service-fields";

export const generateMetadata = titleIn((t) => t.admin.services.edit);

export default async function EditServicePage({
  params,
}: PageProps<"/[lang]/admin/services/[id]">) {
  const context = await requireAdminArea();
  const { locale, t } = await getT();
  const ts = t.admin.services;
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();

  const { data: service, error } = await context.supabase
    .from("services")
    .select("id, name, name_uk, description, description_uk, duration_min, price_cents, is_active")
    .eq("id", id.data)
    .maybeSingle();
  if (error) throw error;
  if (!service) notFound();

  return (
    <>
      <div className="grid gap-1">
        <Link
          href="/admin/services"
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          {ts.all}
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">
          {localized(locale, service.name, service.name_uk)}
        </h1>
      </div>
      <ActionForm
        action={updateService}
        submitLabel={ts.save}
        readOnly={!context.canWrite}
        className="max-w-xl"
      >
        <input type="hidden" name="id" value={service.id} />
        <ServiceFields service={service} />
      </ActionForm>
      {context.canWrite && (
        <section className="grid max-w-xl gap-2 border-t pt-6" aria-labelledby="delete-title">
          <h2 id="delete-title" className="font-semibold">
            {ts.deleteTitle}
          </h2>
          <p className="text-sm text-muted-foreground">{ts.deleteHint}</p>
          <ActionForm
            action={deleteService}
            submitLabel={ts.delete}
            pendingLabel={t.admin.deleting}
            variant="destructive"
          >
            <input type="hidden" name="id" value={service.id} />
          </ActionForm>
        </section>
      )}
    </>
  );
}
