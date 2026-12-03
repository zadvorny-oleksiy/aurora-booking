"use client";

import { useActionState } from "react";

import { signInAsDemoAdmin, type AuthFormState } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";

export function DemoAdminButton() {
  const [state, action, pending] = useActionState<AuthFormState>(signInAsDemoAdmin, {});
  return (
    <form action={action} className="grid gap-2">
      <Button type="submit" variant="outline" size="lg" className="h-10" disabled={pending}>
        {pending ? "Signing in…" : "Explore the admin panel (demo)"}
      </Button>
      <p className="text-sm text-muted-foreground">
        Read-only demo account: look around the dashboard, calendar and settings.
      </p>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
