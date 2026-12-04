"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";

import { signIn, type AuthFormState } from "@/app/[lang]/(auth)/actions";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";

type LoginTexts = {
  email: string;
  password: string;
  signIn: string;
  signingIn: string;
  noAccount: string;
  createOne: string;
  confirmationFailed: string;
  /** Sign-up page in the page's language. */
  signUpHref: string;
};

export function LoginForm({ texts }: { texts: LoginTexts }) {
  const searchParams = useSearchParams();
  const [state, action, pending] = useActionState<AuthFormState, FormData>(signIn, {});
  const urlError =
    searchParams.get("error") === "confirmation_failed" ? texts.confirmationFailed : undefined;
  const error = state.error ?? urlError;

  return (
    <form action={action} className="grid gap-5" noValidate>
      <input type="hidden" name="next" value={searchParams.get("next") ?? ""} />
      <FormField
        id="email"
        name="email"
        type="email"
        label={texts.email}
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        errors={state.fieldErrors?.email}
      />
      <FormField
        id="password"
        name="password"
        type="password"
        label={texts.password}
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
        {pending ? texts.signingIn : texts.signIn}
      </Button>
      <p className="text-sm text-muted-foreground">
        {texts.noAccount}{" "}
        <Link
          href={texts.signUpHref}
          className="font-medium text-foreground underline underline-offset-4"
        >
          {texts.createOne}
        </Link>
      </p>
    </form>
  );
}
