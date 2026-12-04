"use server";

import { z } from "zod";

import { localePath } from "@/i18n/config";
import { translateFieldErrors } from "@/i18n/dictionaries";
import { getRequestT, redirectTo } from "@/i18n/server";
import { getSiteUrl } from "@/lib/env";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { signInSchema, signUpSchema } from "@/lib/validation/auth";
import { createClient } from "@/server/supabase";

export type AuthFormState = {
  /** Form-level error, shown above the submit button. */
  error?: string;
  /** Per-field validation errors. */
  fieldErrors?: Record<string, string[] | undefined>;
  /** Success message (e.g. "check your inbox"). */
  message?: string;
  /** Non-secret values to refill the form after an error. */
  values?: { email?: string; fullName?: string };
};

function formString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function signIn(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const { t } = await getRequestT();
  const values = { email: formString(formData, "email") };
  const parsed = signInSchema.safeParse({
    email: values.email,
    password: formString(formData, "password"),
  });
  if (!parsed.success) {
    return {
      fieldErrors: translateFieldErrors(t, z.flattenError(parsed.error).fieldErrors),
      values,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    // Generic message: never reveal whether an account with this email exists.
    const message =
      error.code === "email_not_confirmed"
        ? t.auth.errors.notConfirmed
        : t.auth.errors.invalidCredentials;
    return { error: message, values };
  }

  return redirectTo(safeRedirectPath(formData.get("next")));
}

export async function signUp(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = {
    email: formString(formData, "email"),
    fullName: formString(formData, "fullName"),
  };
  const { locale, t } = await getRequestT();
  const parsed = signUpSchema.safeParse({ ...values, password: formString(formData, "password") });
  if (!parsed.success) {
    return {
      fieldErrors: translateFieldErrors(t, z.flattenError(parsed.error).fieldErrors),
      values,
    };
  }

  const { fullName, email, password } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // Stored in raw_user_meta_data; the database trigger copies it into profiles.full_name.
      data: { full_name: fullName },
      emailRedirectTo: `${getSiteUrl()}/auth/confirm?next=${localePath(locale, "/account")}`,
    },
  });

  if (error) {
    const message =
      error.code === "weak_password"
        ? t.auth.errors.weakPassword
        : error.code === "over_email_send_rate_limit"
          ? t.auth.errors.rateLimited
          : t.auth.errors.signUpFailed;
    return { error: message, values };
  }

  // If email confirmation is turned off in Supabase, the user is signed in immediately.
  if (data.session) return redirectTo("/account");

  return { message: t.auth.checkInbox(email) };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  return redirectTo("/");
}

/**
 * One-click sign-in to the read-only demo admin account, so potential clients can explore the
 * admin panel without asking for credentials. The password stays on the server (env vars).
 * The account can only read: the database (RLS) rejects every write for the demo_admin role.
 */
export async function signInAsDemoAdmin(): Promise<AuthFormState> {
  const email = process.env.DEMO_ADMIN_EMAIL;
  const password = process.env.DEMO_ADMIN_PASSWORD;
  const { t } = await getRequestT();
  if (!email || !password) return { error: t.auth.errors.demoMissing };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: t.auth.errors.demoFailed };

  return redirectTo("/admin");
}
