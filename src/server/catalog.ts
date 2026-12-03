import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { createPublicClient } from "@/server/supabase-public";

/** Cache tag for services and staff; admin edits call `updateTag(CATALOG_TAG)`. */
export const CATALOG_TAG = "catalog";

export type Service = {
  id: string;
  name: string;
  description: string | null;
  durationMin: number;
  priceCents: number;
};

export type StaffMember = { id: string; name: string; bio: string | null };

/** Active services, as a guest sees them. Cached: the catalogue rarely changes. */
export async function getServices(): Promise<Service[]> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");

  const { data, error } = await createPublicClient()
    .from("services")
    .select("id, name, description, duration_min, price_cents")
    .order("name");
  if (error) throw error;

  return data.map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description,
    durationMin: s.duration_min,
    priceCents: s.price_cents,
  }));
}

/** Active staff members who perform a service. */
export async function getStaffForService(serviceId: string): Promise<StaffMember[]> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");

  const { data, error } = await createPublicClient()
    .from("staff")
    .select("id, name, bio, staff_services!inner(service_id)")
    .eq("staff_services.service_id", serviceId)
    .order("name");
  if (error) throw error;

  return data.map(({ id, name, bio }) => ({ id, name, bio }));
}
