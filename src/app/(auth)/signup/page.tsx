import type { Metadata } from "next";

import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  return (
    <main className="mx-auto grid w-full max-w-sm flex-1 content-center gap-6 px-6 py-16">
      <div className="grid gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Create account</h1>
        <p className="text-muted-foreground">
          Optional: you can also book as a guest. An account lets you see and cancel your bookings.
        </p>
      </div>
      <SignupForm />
    </main>
  );
}
