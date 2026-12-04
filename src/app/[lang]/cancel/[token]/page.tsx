import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { Suspense } from "react";

import { getT } from "@/i18n/server";
import { localePath } from "@/i18n/config";
import { cancelTokenSchema } from "@/lib/validation/booking";

export const metadata: Metadata = {
  title: "Your booking",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** Links in emails sent before rescheduling existed pointed here; the page now lives at /manage. */
export default function OldCancelLink({ params }: PageProps<"/[lang]/cancel/[token]">) {
  return (
    <Suspense>
      <Redirect params={params} />
    </Suspense>
  );
}

async function Redirect({ params }: Pick<PageProps<"/[lang]/cancel/[token]">, "params">) {
  const token = cancelTokenSchema.safeParse((await params).token);
  const { locale } = await getT();
  permanentRedirect(
    localePath(locale, token.success ? `/manage/${token.data}` : "/manage/invalid"),
  );
  return null;
}
