import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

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
  if (!auth) redirect("/login?next=/admin");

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
  if (!context) redirect("/admin");
  return context;
}

export const READ_ONLY_MESSAGE = "The demo admin account is read-only. Changes are not saved.";

/**
 * For server actions that change data: the context of a real admin, or an error message.
 * Checked here for a friendly message; RLS in the database is the actual guarantee.
 */
export async function requireAdminWriter(): Promise<
  { ok: true; context: AdminContext } | { ok: false; error: string }
> {
  const context = await getAdminContext();
  if (!context) return { ok: false, error: "You do not have access to the admin area." };
  if (!context.canWrite) return { ok: false, error: READ_ONLY_MESSAGE };
  return { ok: true, context };
}
