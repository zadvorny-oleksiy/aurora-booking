import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { localized, type Locale } from "@/i18n/config";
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

/** Active services, as a guest sees them, in the page's language. Cached: the catalogue rarely changes. */
export async function getServices(locale: Locale = "en"): Promise<Service[]> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");

  const { data, error } = await createPublicClient()
    .from("services")
    .select("id, name, description, name_uk, description_uk, duration_min, price_cents");
  if (error) throw error;

  return data
    .map((s) => ({
      id: s.id,
      name: localized(locale, s.name, s.name_uk),
      description: s.description && localized(locale, s.description, s.description_uk),
      durationMin: s.duration_min,
      priceCents: s.price_cents,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
}

/** Active staff members who perform a service. */
export async function getStaffForService(
  serviceId: string,
  locale: Locale = "en",
): Promise<StaffMember[]> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");

  const { data, error } = await createPublicClient()
    .from("staff")
    .select("id, name, bio, bio_uk, staff_services!inner(service_id)")
    .eq("staff_services.service_id", serviceId)
    .order("name");
  if (error) throw error;

  return data.map(({ id, name, bio, bio_uk }) => ({
    id,
    name,
    bio: bio && localized(locale, bio, bio_uk),
  }));
}
