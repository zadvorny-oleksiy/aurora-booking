import type { Metadata } from "next";
import { Suspense } from "react";

import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="mx-auto grid w-full max-w-sm flex-1 content-center gap-6 px-6 py-16">
      <div className="grid gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Sign in</h1>
        <p className="text-muted-foreground">See and manage your bookings.</p>
      </div>
      {/* The form reads the URL (?next, ?error), which is only known at request time. */}
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}
