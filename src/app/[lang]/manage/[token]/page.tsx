import { io } from "next/cache";
import Link from "@/components/locale-link";
import { Suspense } from "react";

import { BookingDetails } from "@/components/booking-details";
import { buttonVariants } from "@/components/ui/button";
import { titleIn } from "@/i18n/metadata";
import { getT } from "@/i18n/server";
import { bookingRules } from "@/lib/booking-rules";
import { getSalonTimeZone } from "@/lib/env";
import { cancelTokenSchema } from "@/lib/validation/booking";
import { getBookingByCancelToken } from "@/server/bookings";

import { CancelForm } from "./cancel-form";

export const generateMetadata = titleIn((t) => t.manage.title, {
  robots: { index: false, follow: false },
  // The token is in the URL: never send it to other sites in the Referer header.
  referrer: "no-referrer",
});

/**
 * The page behind the link in every booking email: move the booking or cancel it.
 * Opening the link only SHOWS the booking; changing it needs a button press (POST). Email security
 * scanners open links automatically, and must not cancel or move anyone's appointment by doing so.
 */
export default async function ManageBookingPage({ params }: PageProps<"/[lang]/manage/[token]">) {
  const { t } = await getT();
  return (
    <main className="mx-auto grid w-full max-w-xl flex-1 content-start gap-6 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t.manage.title}</h1>
      <Suspense fallback={<p className="text-muted-foreground">{t.common.loading}</p>}>
        <CancelContent params={params} />
      </Suspense>
    </main>
  );
}

async function CancelContent({ params }: Pick<PageProps<"/[lang]/manage/[token]">, "params">) {
  const { token } = await params;
  await io(); // whether the link has expired depends on the current time
  const parsed = cancelTokenSchema.safeParse(token);
  const { locale, t } = await getT();
  const link = parsed.success ? await getBookingByCancelToken(parsed.data, locale) : null;
  const timeZone = getSalonTimeZone();

  if (!link || link.state === "invalid") {
    return <Message>{t.manage.invalid}</Message>;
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
                {t.manage.change}
              </Link>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t.manage.limitReached(bookingRules.maxReschedules)}
            </p>
          )}
          <CancelForm
            token={parsed.data!}
            texts={{
              cancel: t.manage.cancel,
              cancelling: t.manage.cancelling,
              done: t.manage.cancelledDone,
            }}
          />
        </div>
      )}
      {link.state === "cancelled" && <Message>{t.manage.alreadyCancelled}</Message>}
      {link.state === "expired" && <Message>{t.manage.started}</Message>}
    </>
  );
}

async function Message({ children }: { children: React.ReactNode }) {
  const { t } = await getT();
  return (
    <div className="grid gap-4">
      <p className="rounded-lg border bg-muted/50 p-4">{children}</p>
      <div>
        <Link href="/book" className={buttonVariants({ variant: "outline", size: "lg" })}>
          {t.common.bookAppointment}
        </Link>
      </div>
    </div>
  );
}
