import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { BookingDetails } from "@/components/booking-details";
import { buttonVariants } from "@/components/ui/button";
import { getSalonTimeZone } from "@/lib/env";
import { getBookingSummary } from "@/server/bookings";

export const metadata: Metadata = { title: "Booking confirmed", robots: { index: false } };

export default function BookingConfirmedPage({
  params,
  searchParams,
}: PageProps<"/book/confirmed/[id]">) {
  return (
    <main className="mx-auto grid w-full max-w-xl flex-1 content-start gap-6 px-4 py-10 sm:px-6">
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Confirmation params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Confirmation({
  params,
  searchParams,
}: Pick<PageProps<"/book/confirmed/[id]">, "params" | "searchParams">) {
  const { id } = await params;
  const moved = (await searchParams).moved === "1";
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
          {cancelled ? "Booking cancelled" : moved ? "Booking moved" : "Booking confirmed"}
        </h1>
        {!cancelled && (
          <p className="text-muted-foreground">
            {moved
              ? "Your appointment now has the new time below. We have emailed you the details and a new link to change or cancel it."
              : "See you soon! We have emailed you the details and a link to reschedule or cancel if your plans change."}
          </p>
        )}
      </div>
      <BookingDetails booking={booking} timeZone={timeZone} />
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
