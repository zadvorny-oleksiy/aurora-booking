"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";

import { signIn, type AuthFormState } from "@/app/(auth)/actions";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";

const urlErrors: Record<string, string> = {
  confirmation_failed:
    "This confirmation link is invalid or has expired. Try signing in, or sign up again.",
};

export function LoginForm() {
  const searchParams = useSearchParams();
  const [state, action, pending] = useActionState<AuthFormState, FormData>(signIn, {});
  const urlError = urlErrors[searchParams.get("error") ?? ""];
  const error = state.error ?? urlError;

  return (
    <form action={action} className="grid gap-5" noValidate>
      <input type="hidden" name="next" value={searchParams.get("next") ?? ""} />
      <FormField
        id="email"
        name="email"
        type="email"
        label="Email"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        errors={state.fieldErrors?.email}
      />
      <FormField
        id="password"
        name="password"
        type="password"
        label="Password"
        autoComplete="current-password"
        required
        errors={state.fieldErrors?.password}
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="h-10" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
      <p className="text-sm text-muted-foreground">
        No account yet?{" "}
        <Link href="/signup" className="font-medium text-foreground underline underline-offset-4">
          Create one
        </Link>
      </p>
    </form>
  );
}
