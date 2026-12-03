"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { zodErrors, type ActionState } from "@/lib/action-state";
import { serviceSchema } from "@/lib/validation/admin";
import { requireAdminWriter } from "@/server/admin";
import { CATALOG_TAG } from "@/server/catalog";

const FOREIGN_KEY_VIOLATION = "23503";
const labels = {
  name: "Name",
  description: "Description",
  durationMin: "Duration",
  price: "Price",
};

function parseService(formData: FormData) {
  return serviceSchema.safeParse({
    name: formData.get("name") ?? "",
    description: formData.get("description") ?? "",
    durationMin: formData.get("durationMin") ?? "",
    price: formData.get("price") ?? "",
    isActive: formData.get("isActive") === "on",
  });
}

function toRow(service: z.infer<typeof serviceSchema>) {
  return {
    name: service.name,
    description: service.description,
    duration_min: service.durationMin,
    price_cents: service.price,
    is_active: service.isActive,
  };
}

/** The public booking pages cache the catalogue; refresh it after every change. */
function refreshCatalog() {
  updateTag(CATALOG_TAG);
  revalidatePath("/admin/services");
}

export async function createService(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const auth = await requireAdminWriter();
  if (!auth.ok) return { error: auth.error };
  const parsed = parseService(formData);
  if (!parsed.success) return zodErrors(parsed.error, labels);

  const { data, error } = await auth.context.supabase
    .from("services")
    .insert(toRow(parsed.data))
    .select("id")
    .single();
  if (error) throw error;

  refreshCatalog();
  redirect(`/admin/services/${data.id}?saved=1`);
}

export async function updateService(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const auth = await requireAdminWriter();
  if (!auth.ok) return { error: auth.error };
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Unknown service." };
  const parsed = parseService(formData);
  if (!parsed.success) return zodErrors(parsed.error, labels);

  const { error } = await auth.context.supabase
    .from("services")
    .update(toRow(parsed.data))
    .eq("id", id.data);
  if (error) throw error;

  refreshCatalog();
  return { message: "Saved." };
}

export async function deleteService(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const auth = await requireAdminWriter();
  if (!auth.ok) return { error: auth.error };
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Unknown service." };

  const { error } = await auth.context.supabase.from("services").delete().eq("id", id.data);
  if (error?.code === FOREIGN_KEY_VIOLATION) {
    return {
      error: "This service has bookings, so it cannot be deleted. Make it inactive instead.",
    };
  }
  if (error) throw error;

  refreshCatalog();
  redirect("/admin/services");
}
