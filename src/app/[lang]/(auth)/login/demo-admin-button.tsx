"use client";

import { useActionState } from "react";

import { signInAsDemoAdmin, type AuthFormState } from "@/app/[lang]/(auth)/actions";
import { Button } from "@/components/ui/button";

export function DemoAdminButton({
  texts,
}: {
  texts: { button: string; hint: string; signingIn: string };
}) {
  const [state, action, pending] = useActionState<AuthFormState>(signInAsDemoAdmin, {});
  return (
    <form action={action} className="grid gap-2">
      <Button type="submit" variant="outline" size="lg" className="h-10" disabled={pending}>
        {pending ? texts.signingIn : texts.button}
      </Button>
      <p className="text-sm text-muted-foreground">{texts.hint}</p>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
