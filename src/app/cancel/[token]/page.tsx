import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";

import { BookingDetails } from "@/components/booking-details";
import { buttonVariants } from "@/components/ui/button";
import { getSalonTimeZone } from "@/lib/env";
import { cancelTokenSchema } from "@/lib/validation/booking";
import { getBookingByCancelToken } from "@/server/bookings";

import { CancelForm } from "./cancel-form";

export const metadata: Metadata = {
  title: "Cancel booking",
  robots: { index: false, follow: false },
  // The token is in the URL: never send it to other sites in the Referer header.
  referrer: "no-referrer",
};

/**
 * Opening the link only SHOWS the booking; cancelling needs a button press (POST). Email security
 * scanners open links automatically, and must not cancel anyone's appointment by doing so.
 */
export default function CancelPage({ params }: PageProps<"/cancel/[token]">) {
  return (
    <main className="mx-auto grid w-full max-w-xl flex-1 content-start gap-6 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Cancel booking</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <CancelContent params={params} />
      </Suspense>
    </main>
  );
}

async function CancelContent({ params }: Pick<PageProps<"/cancel/[token]">, "params">) {
  const { token } = await params;
  await io(); // whether the link has expired depends on the current time
  const parsed = cancelTokenSchema.safeParse(token);
  const link = parsed.success ? await getBookingByCancelToken(parsed.data) : null;
  const timeZone = getSalonTimeZone();

  if (!link || link.state === "invalid") {
    return (
      <Message>
        This cancellation link is not valid or has already been used. If you still need to change
        your booking, please contact the salon.
      </Message>
    );
  }

  return (
    <>
      <BookingDetails booking={link.booking} timeZone={timeZone} />
      {link.state === "active" && <CancelForm token={parsed.data!} />}
      {link.state === "cancelled" && <Message>This booking has already been cancelled.</Message>}
      {link.state === "expired" && (
        <Message>
          This appointment has already started, so it can no longer be cancelled online.
        </Message>
      )}
    </>
  );
}

function Message({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid gap-4">
      <p className="rounded-lg border bg-muted/50 p-4">{children}</p>
      <div>
        <Link href="/book" className={buttonVariants({ variant: "outline", size: "lg" })}>
          Book an appointment
        </Link>
      </div>
    </div>
  );
}
