"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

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
  const values = { email: formString(formData, "email") };
  const parsed = signInSchema.safeParse({
    email: values.email,
    password: formString(formData, "password"),
  });
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    // Generic message: never reveal whether an account with this email exists.
    const message =
      error.code === "email_not_confirmed"
        ? "Please confirm your email first. Check your inbox for the link."
        : "Invalid email or password.";
    return { error: message, values };
  }

  redirect(safeRedirectPath(formData.get("next")));
}

export async function signUp(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = {
    email: formString(formData, "email"),
    fullName: formString(formData, "fullName"),
  };
  const parsed = signUpSchema.safeParse({ ...values, password: formString(formData, "password") });
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  }

  const { fullName, email, password } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // Stored in raw_user_meta_data; the database trigger copies it into profiles.full_name.
      data: { full_name: fullName },
      emailRedirectTo: `${getSiteUrl()}/auth/confirm?next=/account`,
    },
  });

  if (error) {
    const message =
      error.code === "weak_password"
        ? "This password is too weak. Try a longer one."
        : error.code === "over_email_send_rate_limit"
          ? "Too many sign-up attempts. Please try again later."
          : "Could not create the account. Please try again.";
    return { error: message, values };
  }

  // If email confirmation is turned off in Supabase, the user is signed in immediately.
  if (data.session) redirect("/account");

  return {
    message: `We sent a confirmation link to ${email}. Open it to activate your account.`,
  };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

/**
 * One-click sign-in to the read-only demo admin account, so potential clients can explore the
 * admin panel without asking for credentials. The password stays on the server (env vars).
 * The account can only read: the database (RLS) rejects every write for the demo_admin role.
 */
export async function signInAsDemoAdmin(): Promise<AuthFormState> {
  const email = process.env.DEMO_ADMIN_EMAIL;
  const password = process.env.DEMO_ADMIN_PASSWORD;
  if (!email || !password) return { error: "The demo admin account is not configured." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Could not sign in to the demo account. Please try again later." };

  redirect("/admin");
}
