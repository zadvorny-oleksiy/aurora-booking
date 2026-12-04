import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { rescheduleMyBooking } from "@/app/actions/reschedule";
import { RescheduleView } from "@/components/reschedule/reschedule-view";
import { bookingRules } from "@/lib/booking-rules";
import { getCustomerBooking } from "@/server/bookings";
import { getCurrentUserClaims } from "@/server/supabase";

export const metadata: Metadata = { title: "Change date or time" };

const dateParam = z.iso.date().optional().catch(undefined);

export default function RescheduleMyBookingPage({
  params,
  searchParams,
}: PageProps<"/account/bookings/[id]/reschedule">) {
  return (
    <main className="mx-auto grid w-full max-w-3xl flex-1 content-start gap-6 px-4 py-10 sm:px-6">
      <div className="grid gap-1">
        <Link
          href="/account"
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          ← My account
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">Change date or time</h1>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Content params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Content({
  params,
  searchParams,
}: Pick<PageProps<"/account/bookings/[id]/reschedule">, "params" | "searchParams">) {
  const { id } = await params;
  const claims = await getCurrentUserClaims();
  if (!claims) redirect(`/login?next=/account/bookings/${encodeURIComponent(id)}/reschedule`);

  const bookingId = z.uuid().safeParse(id);
  const date = dateParam.parse((await searchParams).date);
  await io();
  const booking = bookingId.success ? await getCustomerBooking(bookingId.data, claims.sub) : null;

  const movable =
    booking &&
    booking.status === "confirmed" &&
    hasNotStarted(booking.startsAt) &&
    booking.rescheduleCount < bookingRules.maxReschedules;
  if (!movable) {
    return (
      <p className="rounded-lg border bg-muted/50 p-4">
        This booking can no longer be moved online. If you need to change it, please contact the
        salon.
      </p>
    );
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
