import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { ActionForm } from "@/components/admin/action-form";
import { requireAdminArea } from "@/server/admin";

import { deleteService, updateService } from "../actions";
import { ServiceFields } from "../service-fields";

export const metadata = { title: "Edit service" };

export default async function EditServicePage({ params }: PageProps<"/admin/services/[id]">) {
  const context = await requireAdminArea();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();

  const { data: service, error } = await context.supabase
    .from("services")
    .select("id, name, description, duration_min, price_cents, is_active")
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
          ← All services
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">{service.name}</h1>
      </div>
      <ActionForm
        action={updateService}
        submitLabel="Save changes"
        readOnly={!context.canWrite}
        className="max-w-xl"
      >
        <input type="hidden" name="id" value={service.id} />
        <ServiceFields service={service} />
      </ActionForm>
      {context.canWrite && (
        <section className="grid max-w-xl gap-2 border-t pt-6" aria-labelledby="delete-title">
          <h2 id="delete-title" className="font-semibold">
            Delete service
          </h2>
          <p className="text-sm text-muted-foreground">
            Only possible if it has never been booked. Otherwise, make it inactive.
          </p>
          <ActionForm
            action={deleteService}
            submitLabel="Delete service"
            pendingLabel="Deleting…"
            variant="destructive"
          >
            <input type="hidden" name="id" value={service.id} />
          </ActionForm>
        </section>
      )}
    </>
  );
}
