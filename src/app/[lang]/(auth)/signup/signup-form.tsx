"use client";

import Link from "next/link";
import { useActionState } from "react";

import { signUp, type AuthFormState } from "@/app/[lang]/(auth)/actions";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";

type SignupTexts = {
  fullName: string;
  email: string;
  password: string;
  passwordHint: string;
  create: string;
  creating: string;
  haveAccount: string;
  signIn: string;
  /** Sign-in page in the page's language. */
  signInHref: string;
};

export function SignupForm({ texts }: { texts: SignupTexts }) {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(signUp, {});

  if (state.message) {
    return (
      <p role="status" className="rounded-lg border bg-muted/50 p-4">
        {state.message}
      </p>
    );
  }

  return (
    <form action={action} className="grid gap-5" noValidate>
      <FormField
        id="fullName"
        name="fullName"
        label={texts.fullName}
        autoComplete="name"
        required
        defaultValue={state.values?.fullName}
        errors={state.fieldErrors?.fullName}
      />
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
        autoComplete="new-password"
        required
        minLength={8}
        hint={texts.passwordHint}
        errors={state.fieldErrors?.password}
      />
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" className="h-10" disabled={pending}>
        {pending ? texts.creating : texts.create}
      </Button>
      <p className="text-sm text-muted-foreground">
        {texts.haveAccount}{" "}
        <Link
          href={texts.signInHref}
          className="font-medium text-foreground underline underline-offset-4"
        >
          {texts.signIn}
        </Link>
      </p>
    </form>
  );
}
