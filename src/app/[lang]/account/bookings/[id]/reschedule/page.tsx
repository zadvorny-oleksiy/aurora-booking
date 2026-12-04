import { io } from "next/cache";
import Link from "@/components/locale-link";
import { Suspense } from "react";
import { z } from "zod";

import { rescheduleMyBooking } from "@/app/actions/reschedule";
import { RescheduleView } from "@/components/reschedule/reschedule-view";
import { titleIn } from "@/i18n/metadata";
import { getT, redirectTo } from "@/i18n/server";
import { bookingRules } from "@/lib/booking-rules";
import { getCustomerBooking } from "@/server/bookings";
import { getCurrentUserClaims } from "@/server/supabase";

export const generateMetadata = titleIn((t) => t.reschedule.title);

const dateParam = z.iso.date().optional().catch(undefined);

export default async function RescheduleMyBookingPage({
  params,
  searchParams,
}: PageProps<"/[lang]/account/bookings/[id]/reschedule">) {
  const { t } = await getT();
  return (
    <main className="mx-auto grid w-full max-w-3xl flex-1 content-start gap-6 px-4 py-10 sm:px-6">
      <div className="grid gap-1">
        <Link
          href="/account"
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          {t.reschedule.backToAccount}
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">{t.reschedule.title}</h1>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">{t.common.loading}</p>}>
        <Content params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Content({
  params,
  searchParams,
}: Pick<PageProps<"/[lang]/account/bookings/[id]/reschedule">, "params" | "searchParams">) {
  const { id } = await params;
  const claims = await getCurrentUserClaims();
  if (!claims) {
    return redirectTo(`/login?next=/account/bookings/${encodeURIComponent(id)}/reschedule`);
  }
  const { locale, t } = await getT();

  const bookingId = z.uuid().safeParse(id);
  const date = dateParam.parse((await searchParams).date);
  await io();
  const booking = bookingId.success
    ? await getCustomerBooking(bookingId.data, claims.sub, locale)
    : null;

  const movable =
    booking &&
    booking.status === "confirmed" &&
    hasNotStarted(booking.startsAt) &&
    booking.rescheduleCount < bookingRules.maxReschedules;
  if (!movable) {
    return <p className="rounded-lg border bg-muted/50 p-4">{t.reschedule.notMovableContact}</p>;
  }

  return (
    <RescheduleView
      booking={booking}
      requestedDate={date}
      href={(d) => `/account/bookings/${booking.id}/reschedule?date=${d}`}
      action={rescheduleMyBooking}
      hidden={{ bookingId: booking.id }}
    />
  );
}

/** Called after `io()`, so the time is read per request. */
function hasNotStarted(startsAt: string) {
  return new Date(startsAt).getTime() > Date.now();
}
