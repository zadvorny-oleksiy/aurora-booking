import "server-only";

import { cache } from "react";

import { getRequestT, redirectTo } from "@/i18n/server";
import type { Enums } from "@/lib/supabase/database.types";
import { createClient } from "@/server/supabase";

export type AdminRole = Extract<Enums<"user_role">, "admin" | "demo_admin">;

export type AdminContext = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  role: AdminRole;
  /** Only real admins can change data. The database enforces this too (RLS). */
  canWrite: boolean;
};

/**
 * The signed-in user's admin context, or `null` for customers. Redirects guests to sign in.
 * Cached per request, so the layout and the page share one lookup.
 */
export const getAdminContext = cache(async (): Promise<AdminContext | null> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth) return redirectTo("/login?next=/admin");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", auth.claims.sub)
    .maybeSingle();

  if (profile?.role !== "admin" && profile?.role !== "demo_admin") return null;
  return {
    supabase,
    userId: auth.claims.sub,
    role: profile.role,
    canWrite: profile.role === "admin",
  };
});

/** For pages: the admin context. Customers never reach page content (the layout stops them). */
export async function requireAdminArea() {
  const context = await getAdminContext();
  if (!context) return redirectTo("/admin");
  return context;
}

/**
 * For server actions that change data: the context of a real admin, or an error message.
 * Checked here for a friendly message; RLS in the database is the actual guarantee.
 */
export async function requireAdminWriter(): Promise<
  { ok: true; context: AdminContext } | { ok: false; error: string }
> {
  const context = await getAdminContext();
  const { t } = await getRequestT();
  if (!context) return { ok: false, error: t.admin.noAccessShort };
  if (!context.canWrite) return { ok: false, error: t.admin.readOnly };
  return { ok: true, context };
}
