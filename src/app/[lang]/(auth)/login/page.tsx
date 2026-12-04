import { Suspense } from "react";

import { localePath } from "@/i18n/config";
import { titleIn } from "@/i18n/metadata";
import { getT } from "@/i18n/server";

import { DemoAdminButton } from "./demo-admin-button";
import { LoginForm } from "./login-form";

export const generateMetadata = titleIn((t) => t.auth.signInTitle);

export default async function LoginPage() {
  const { locale, t } = await getT();
  return (
    <main className="mx-auto grid w-full max-w-sm flex-1 content-center gap-6 px-6 py-16">
      <div className="grid gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{t.auth.signInTitle}</h1>
        <p className="text-muted-foreground">{t.auth.signInIntro}</p>
      </div>
      {/* The form reads the URL (?next, ?error), which is only known at request time. */}
      <Suspense>
        <LoginForm
          texts={{
            email: t.auth.email,
            password: t.auth.password,
            signIn: t.common.signIn,
            signingIn: t.auth.signingIn,
            noAccount: t.auth.noAccount,
            createOne: t.auth.createOne,
            confirmationFailed: t.auth.errors.confirmationFailed,
            signUpHref: localePath(locale, "/signup"),
          }}
        />
      </Suspense>
      {process.env.DEMO_ADMIN_EMAIL && process.env.DEMO_ADMIN_PASSWORD && (
        <div className="grid gap-3 border-t pt-6">
          <DemoAdminButton
            texts={{
              button: t.auth.demoButton,
              hint: t.auth.demoHint,
              signingIn: t.auth.signingIn,
            }}
          />
        </div>
      )}
    </main>
  );
}
