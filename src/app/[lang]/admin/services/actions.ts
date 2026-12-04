"use server";

import { updateTag } from "next/cache";
import { z } from "zod";

import { getRequestT, redirectTo, revalidateLocalized } from "@/i18n/server";
import { zodErrors, type ActionState } from "@/lib/action-state";
import { serviceSchema } from "@/lib/validation/admin";
import { requireAdminWriter } from "@/server/admin";
import { CATALOG_TAG } from "@/server/catalog";

const FOREIGN_KEY_VIOLATION = "23503";
function parseService(formData: FormData) {
  return serviceSchema.safeParse({
    name: formData.get("name") ?? "",
    nameUk: formData.get("nameUk") ?? "",
    description: formData.get("description") ?? "",
    descriptionUk: formData.get("descriptionUk") ?? "",
    durationMin: formData.get("durationMin") ?? "",
    price: formData.get("price") ?? "",
    isActive: formData.get("isActive") === "on",
  });
}

function toRow(service: z.infer<typeof serviceSchema>) {
  return {
    name: service.name,
    name_uk: service.nameUk,
    description: service.description,
    description_uk: service.descriptionUk,
    duration_min: service.durationMin,
    price_cents: service.price,
    is_active: service.isActive,
  };
}

/** The public booking pages cache the catalogue; refresh it after every change. */
function refreshCatalog() {
  updateTag(CATALOG_TAG);
  revalidateLocalized("/admin/services");
}

export async function createService(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const auth = await requireAdminWriter();
  if (!auth.ok) return { error: auth.error };
  const { t } = await getRequestT();
  const parsed = parseService(formData);
  if (!parsed.success) return zodErrors(parsed.error, t, t.admin.services.labels);

  const { data, error } = await auth.context.supabase
    .from("services")
    .insert(toRow(parsed.data))
    .select("id")
    .single();
  if (error) throw error;

  refreshCatalog();
  return redirectTo(`/admin/services/${data.id}?saved=1`);
}

export async function updateService(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const auth = await requireAdminWriter();
  if (!auth.ok) return { error: auth.error };
  const { t } = await getRequestT();
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: t.admin.services.unknown };
  const parsed = parseService(formData);
  if (!parsed.success) return zodErrors(parsed.error, t, t.admin.services.labels);

  const { error } = await auth.context.supabase
    .from("services")
    .update(toRow(parsed.data))
    .eq("id", id.data);
  if (error) throw error;

  refreshCatalog();
  return { message: t.admin.saved };
}

export async function deleteService(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const auth = await requireAdminWriter();
  if (!auth.ok) return { error: auth.error };
  const { t } = await getRequestT();
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: t.admin.services.unknown };

  const { error } = await auth.context.supabase.from("services").delete().eq("id", id.data);
  if (error?.code === FOREIGN_KEY_VIOLATION) {
    return { error: t.admin.services.hasBookings };
  }
  if (error) throw error;

  refreshCatalog();
  return redirectTo("/admin/services");
}
