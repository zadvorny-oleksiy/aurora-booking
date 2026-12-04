import { localePath } from "@/i18n/config";
import { titleIn } from "@/i18n/metadata";
import { getT } from "@/i18n/server";

import { SignupForm } from "./signup-form";

export const generateMetadata = titleIn((t) => t.auth.signUpTitle);

export default async function SignupPage() {
  const { locale, t } = await getT();
  return (
    <main className="mx-auto grid w-full max-w-sm flex-1 content-center gap-6 px-6 py-16">
      <div className="grid gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{t.auth.signUpTitle}</h1>
        <p className="text-muted-foreground">{t.auth.signUpIntro}</p>
      </div>
      <SignupForm
        texts={{
          fullName: t.auth.fullName,
          email: t.auth.email,
          password: t.auth.password,
          passwordHint: t.auth.passwordHint,
          create: t.auth.signUpTitle,
          creating: t.auth.creating,
          haveAccount: t.auth.haveAccount,
          signIn: t.common.signIn,
          signInHref: localePath(locale, "/login"),
        }}
      />
    </main>
  );
}
