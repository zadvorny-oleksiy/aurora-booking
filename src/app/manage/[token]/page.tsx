import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";

import { BookingDetails } from "@/components/booking-details";
import { buttonVariants } from "@/components/ui/button";
import { bookingRules } from "@/lib/booking-rules";
import { getSalonTimeZone } from "@/lib/env";
import { cancelTokenSchema } from "@/lib/validation/booking";
import { getBookingByCancelToken } from "@/server/bookings";

import { CancelForm } from "./cancel-form";

export const metadata: Metadata = {
  title: "Your booking",
  robots: { index: false, follow: false },
  // The token is in the URL: never send it to other sites in the Referer header.
  referrer: "no-referrer",
};

/**
 * The page behind the link in every booking email: move the booking or cancel it.
 * Opening the link only SHOWS the booking; changing it needs a button press (POST). Email security
 * scanners open links automatically, and must not cancel or move anyone's appointment by doing so.
 */
export default function ManageBookingPage({ params }: PageProps<"/manage/[token]">) {
  return (
    <main className="mx-auto grid w-full max-w-xl flex-1 content-start gap-6 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Your booking</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <CancelContent params={params} />
      </Suspense>
    </main>
  );
}

async function CancelContent({ params }: Pick<PageProps<"/manage/[token]">, "params">) {
  const { token } = await params;
  await io(); // whether the link has expired depends on the current time
  const parsed = cancelTokenSchema.safeParse(token);
  const link = parsed.success ? await getBookingByCancelToken(parsed.data) : null;
  const timeZone = getSalonTimeZone();

  if (!link || link.state === "invalid") {
    return (
      <Message>
        This link is not valid or has already been used. Each new email about your booking (for
        example after you move it) has a new link; the older ones stop working. If you still need to
        change your booking, please contact the salon.
      </Message>
    );
  }

  return (
    <>
      <BookingDetails booking={link.booking} timeZone={timeZone} />
      {link.state === "active" && (
        <div className="grid gap-6">
          {link.booking.rescheduleCount < bookingRules.maxReschedules ? (
            <div>
              <Link
                href={`/manage/${parsed.data!}/reschedule`}
                className={buttonVariants({ size: "lg", className: "h-10" })}
              >
                Change date or time
              </Link>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              This booking has been moved {bookingRules.maxReschedules} times, which is the online
              limit. To move it again, please contact the salon.
            </p>
          )}
          <CancelForm token={parsed.data!} />
        </div>
      )}
      {link.state === "cancelled" && <Message>This booking has already been cancelled.</Message>}
      {link.state === "expired" && (
        <Message>
          This appointment has already started, so it can no longer be changed online.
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
