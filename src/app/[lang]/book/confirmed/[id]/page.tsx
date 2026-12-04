import Link from "@/components/locale-link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { BookingDetails } from "@/components/booking-details";
import { buttonVariants } from "@/components/ui/button";
import { titleIn } from "@/i18n/metadata";
import { getT } from "@/i18n/server";
import { getSalonTimeZone } from "@/lib/env";
import { getBookingSummary } from "@/server/bookings";
import { telegramConfig } from "@/server/telegram/api";

export const generateMetadata = titleIn((t) => t.confirmed.metaTitle, {
  robots: { index: false },
});

export default async function BookingConfirmedPage({
  params,
  searchParams,
}: PageProps<"/[lang]/book/confirmed/[id]">) {
  const { t } = await getT();
  return (
    <main className="mx-auto grid w-full max-w-xl flex-1 content-start gap-6 px-4 py-10 sm:px-6">
      <Suspense fallback={<p className="text-muted-foreground">{t.common.loading}</p>}>
        <Confirmation params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Confirmation({
  params,
  searchParams,
}: Pick<PageProps<"/[lang]/book/confirmed/[id]">, "params" | "searchParams">) {
  const { id } = await params;
  const moved = (await searchParams).moved === "1";
  const parsedId = z.uuid().safeParse(id);
  if (!parsedId.success) notFound();

  const { locale, t } = await getT();
  const booking = await getBookingSummary(parsedId.data, locale);
  if (!booking) notFound();

  const timeZone = getSalonTimeZone();
  const cancelled = booking.status === "cancelled";

  return (
    <>
      <div className="grid gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">
          {cancelled ? t.confirmed.cancelled : moved ? t.confirmed.moved : t.confirmed.confirmed}
        </h1>
        {!cancelled && (
          <p className="text-muted-foreground">
            {moved ? t.confirmed.movedText : t.confirmed.seeYou}
          </p>
        )}
      </div>
      <BookingDetails booking={booking} timeZone={timeZone} />
      {!cancelled && telegramConfig() && (
        <div className="grid gap-2 rounded-lg border p-4">
          {booking.telegramLinked ? (
            <p className="text-sm">{t.confirmed.telegramOn}</p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">{t.confirmed.telegramOffer}</p>
              <div>
                {/* A plain link: the route redirects to t.me with a one-time code. */}
                <a
                  href={`/${locale}/book/confirmed/${booking.id}/telegram`}
                  className={buttonVariants({ variant: "outline" })}
                >
                  {t.confirmed.telegramButton}
                </a>
              </div>
            </>
          )}
        </div>
      )}
      <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
        {t.confirmed.demoNote}
      </p>
      <div className="flex flex-wrap gap-3">
        <Link href="/" className={buttonVariants({ variant: "outline", size: "lg" })}>
          {t.common.backToHome}
        </Link>
        <Link href="/book" className={buttonVariants({ size: "lg" })}>
          {t.confirmed.bookAnother}
        </Link>
      </div>
    </>
  );
}
