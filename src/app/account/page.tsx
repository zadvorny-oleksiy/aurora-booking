import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { signOut } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import type { Enums } from "@/lib/supabase/database.types";
import { createClient } from "@/server/supabase";

export const metadata: Metadata = { title: "My account" };

const roleLabels: Record<Enums<"user_role">, string> = {
  customer: "Customer",
  admin: "Administrator",
  demo_admin: "Demo admin (read-only)",
};

export default function AccountPage() {
  return (
    <main className="mx-auto grid w-full max-w-2xl flex-1 content-start gap-6 px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">My account</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <AccountDetails />
      </Suspense>
    </main>
  );
}

async function AccountDetails() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth) redirect("/login?next=/account");

  // RLS guarantees this returns only the signed-in user's own profile.
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", auth.claims.sub)
    .single();

  return (
    <div className="grid gap-6">
      <dl className="grid gap-4 rounded-lg border p-6 sm:grid-cols-[8rem_1fr]">
        <dt className="text-sm text-muted-foreground">Name</dt>
        <dd>{profile?.full_name ?? "—"}</dd>
        <dt className="text-sm text-muted-foreground">Email</dt>
        <dd>{auth.claims.email}</dd>
        <dt className="text-sm text-muted-foreground">Role</dt>
        <dd>{profile ? roleLabels[profile.role] : "—"}</dd>
      </dl>
      <p className="text-muted-foreground">Your bookings will appear here.</p>
      <form action={signOut}>
        <Button type="submit" variant="outline" size="lg" className="h-10">
          Sign out
        </Button>
      </form>
    </div>
  );
}
