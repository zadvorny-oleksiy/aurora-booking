import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";

import { rescheduleWithToken } from "@/app/actions/reschedule";
import { RescheduleView } from "@/components/reschedule/reschedule-view";
import { bookingRules } from "@/lib/booking-rules";
import { cancelTokenSchema } from "@/lib/validation/booking";
import { getBookingByCancelToken } from "@/server/bookings";

export const metadata: Metadata = {
  title: "Change date or time",
  robots: { index: false, follow: false },
  // The token is in the URL: never send it to other sites in the Referer header.
  referrer: "no-referrer",
};

const dateParam = z.iso.date().optional().catch(undefined);

export default function RescheduleWithLinkPage({
  params,
  searchParams,
}: PageProps<"/manage/[token]/reschedule">) {
  return (
    <main className="mx-auto grid w-full max-w-3xl flex-1 content-start gap-6 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Change date or time</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Content params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Content({
  params,
  searchParams,
}: Pick<PageProps<"/manage/[token]/reschedule">, "params" | "searchParams">) {
  const token = cancelTokenSchema.safeParse((await params).token);
  const date = dateParam.parse((await searchParams).date);
  await io();
  const link = token.success ? await getBookingByCancelToken(token.data) : null;

  if (
    !link ||
    link.state !== "active" ||
    link.booking.rescheduleCount >= bookingRules.maxReschedules
  ) {
    return (
      <p className="rounded-lg border bg-muted/50 p-4">
        This booking can no longer be moved online.{" "}
        {token.success && (
          <Link href={`/manage/${token.data}`} className="underline underline-offset-4">
            See why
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
