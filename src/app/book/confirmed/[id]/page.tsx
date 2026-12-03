import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { buttonVariants } from "@/components/ui/button";
import { getSalonTimeZone } from "@/lib/env";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { zonedDate } from "@/lib/zoned-time";
import { getBookingSummary } from "@/server/bookings";

export const metadata: Metadata = { title: "Booking confirmed", robots: { index: false } };

export default function BookingConfirmedPage({ params }: PageProps<"/book/confirmed/[id]">) {
  return (
    <main className="mx-auto grid w-full max-w-xl flex-1 content-start gap-6 px-4 py-10 sm:px-6">
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Confirmation params={params} />
      </Suspense>
    </main>
  );
}

async function Confirmation({ params }: Pick<PageProps<"/book/confirmed/[id]">, "params">) {
  const { id } = await params;
  const parsedId = z.uuid().safeParse(id);
  if (!parsedId.success) notFound();

  const booking = await getBookingSummary(parsedId.data);
  if (!booking) notFound();

  const timeZone = getSalonTimeZone();
  const cancelled = booking.status === "cancelled";

  return (
    <>
      <div className="grid gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">
          {cancelled ? "Booking cancelled" : "Booking confirmed"}
        </h1>
        {!cancelled && (
          <p className="text-muted-foreground">
            See you soon! Keep this page or your confirmation email for the details.
          </p>
        )}
      </div>
      <dl className="grid gap-4 rounded-lg border p-6 sm:grid-cols-[8rem_1fr]">
        <dt className="text-sm text-muted-foreground">Service</dt>
        <dd>{booking.serviceName}</dd>
        <dt className="text-sm text-muted-foreground">Specialist</dt>
        <dd>{booking.staffName}</dd>
        <dt className="text-sm text-muted-foreground">Date</dt>
        <dd>{formatDate(zonedDate(new Date(booking.startsAt), timeZone))}</dd>
        <dt className="text-sm text-muted-foreground">Time</dt>
        <dd className="tabular-nums">
          {formatTime(booking.startsAt, timeZone)}–{formatTime(booking.endsAt, timeZone)}
        </dd>
        <dt className="text-sm text-muted-foreground">Price</dt>
        <dd>{formatPrice(booking.priceCents)}, paid at the salon</dd>
      </dl>
      <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
        Portfolio demo: Aurora Studio is a fictional salon, so no real appointment has been made.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link href="/" className={buttonVariants({ variant: "outline", size: "lg" })}>
          Back to home
        </Link>
        <Link href="/book" className={buttonVariants({ size: "lg" })}>
          Book another
        </Link>
      </div>
    </>
  );
}
