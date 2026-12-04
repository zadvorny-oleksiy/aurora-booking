import { io } from "next/cache";
import Link from "@/components/locale-link";
import { Suspense } from "react";
import { z } from "zod";

import { rescheduleWithToken } from "@/app/actions/reschedule";
import { RescheduleView } from "@/components/reschedule/reschedule-view";
import { titleIn } from "@/i18n/metadata";
import { getT } from "@/i18n/server";
import { bookingRules } from "@/lib/booking-rules";
import { cancelTokenSchema } from "@/lib/validation/booking";
import { getBookingByCancelToken } from "@/server/bookings";

export const generateMetadata = titleIn((t) => t.reschedule.title, {
  robots: { index: false, follow: false },
  // The token is in the URL: never send it to other sites in the Referer header.
  referrer: "no-referrer",
});

const dateParam = z.iso.date().optional().catch(undefined);

export default async function RescheduleWithLinkPage({
  params,
  searchParams,
}: PageProps<"/[lang]/manage/[token]/reschedule">) {
  const { t } = await getT();
  return (
    <main className="mx-auto grid w-full max-w-3xl flex-1 content-start gap-6 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t.reschedule.title}</h1>
      <Suspense fallback={<p className="text-muted-foreground">{t.common.loading}</p>}>
        <Content params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Content({
  params,
  searchParams,
}: Pick<PageProps<"/[lang]/manage/[token]/reschedule">, "params" | "searchParams">) {
  const token = cancelTokenSchema.safeParse((await params).token);
  const date = dateParam.parse((await searchParams).date);
  await io();
  const { locale, t } = await getT();
  const link = token.success ? await getBookingByCancelToken(token.data, locale) : null;

  if (
    !link ||
    link.state !== "active" ||
    link.booking.rescheduleCount >= bookingRules.maxReschedules
  ) {
    return (
      <p className="rounded-lg border bg-muted/50 p-4">
        {t.reschedule.notMovable}{" "}
        {token.success && (
          <Link href={`/manage/${token.data}`} className="underline underline-offset-4">
            {t.reschedule.seeWhy}
          </Link>
        )}
      </p>
    );
  }

  return (
    <RescheduleView
      booking={link.booking}
      requestedDate={date}
      href={(d) => `/manage/${token.data}/reschedule?date=${d}`}
      action={rescheduleWithToken}
      hidden={{ token: token.data! }}
    />
  );
}
