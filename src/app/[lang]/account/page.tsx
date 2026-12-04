import { io } from "next/cache";
import Link from "@/components/locale-link";
import { Suspense } from "react";

import { signOut } from "@/app/[lang]/(auth)/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { localized } from "@/i18n/config";
import { titleIn } from "@/i18n/metadata";
import { getT, redirectTo } from "@/i18n/server";
import { bookingRules } from "@/lib/booking-rules";
import { getSalonTimeZone } from "@/lib/env";
import { formatDate, formatTime } from "@/lib/format";
import { zonedDate } from "@/lib/zoned-time";
import { createClient } from "@/server/supabase";

import { CancelBookingButton } from "./cancel-button";

export const generateMetadata = titleIn((t) => t.account.title);

export default async function AccountPage() {
  const { t } = await getT();
  return (
    <main className="mx-auto grid w-full max-w-2xl flex-1 content-start gap-6 px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="text-3xl font-semibold tracking-tight">{t.account.title}</h1>
      <Suspense fallback={<p className="text-muted-foreground">{t.common.loading}</p>}>
        <AccountDetails />
      </Suspense>
    </main>
  );
}

async function AccountDetails() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth) return redirectTo("/login?next=/account");
  const { locale, t } = await getT();

  // RLS guarantees both queries return only the signed-in user's own rows.
  const [{ data: profile }, { data: bookings, error }] = await Promise.all([
    supabase.from("profiles").select("full_name, role").eq("id", auth.claims.sub).single(),
    supabase
      .from("bookings")
      .select(
        "id, status, starts_at, ends_at, reschedule_count, services(name, name_uk), staff(name)",
      )
      .eq("customer_id", auth.claims.sub)
      .order("starts_at", { ascending: false })
      .limit(50),
  ]);
  if (error) throw error;

  const timeZone = getSalonTimeZone();
  const now = await currentTimeMs();
  const upcoming = bookings
    .filter((b) => b.status === "confirmed" && new Date(b.starts_at).getTime() > now)
    .reverse();
  const past = bookings.filter((b) => !upcoming.includes(b));

  const day = (instant: string) => formatDate(zonedDate(new Date(instant), timeZone), { locale });
  const at = (instant: string) => formatTime(instant, timeZone, locale);
  const serviceName = (b: (typeof bookings)[number]) =>
    localized(locale, b.services.name, b.services.name_uk);
  const describe = (b: (typeof bookings)[number]) =>
    t.account.describe(serviceName(b), b.staff.name, day(b.starts_at), at(b.starts_at));

  return (
    <div className="grid gap-10">
      <dl className="grid gap-4 rounded-lg border p-6 sm:grid-cols-[8rem_1fr]">
        <dt className="text-sm text-muted-foreground">{t.account.name}</dt>
        <dd>{profile?.full_name ?? "—"}</dd>
        <dt className="text-sm text-muted-foreground">{t.account.email}</dt>
        <dd>{auth.claims.email}</dd>
        <dt className="text-sm text-muted-foreground">{t.account.role}</dt>
        <dd>{profile ? t.account.roles[profile.role] : "—"}</dd>
      </dl>

      <section className="grid gap-4" aria-labelledby="upcoming-title">
        <h2 id="upcoming-title" className="text-xl font-semibold">
          {t.account.upcoming}
        </h2>
        {upcoming.length === 0 ? (
          <p className="text-muted-foreground">
            {t.account.noUpcoming}{" "}
            <Link href="/book" className="font-medium text-foreground underline underline-offset-4">
              {t.common.bookAppointment}
            </Link>
          </p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {upcoming.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div className="grid gap-1">
                  <span className="font-medium">{serviceName(b)}</span>
                  <span className="text-sm text-muted-foreground">
                    {day(b.starts_at)}, {at(b.starts_at)}–{at(b.ends_at)} · {b.staff.name}
                  </span>
                </div>
                <div className="flex flex-wrap items-start gap-2">
                  {b.reschedule_count < bookingRules.maxReschedules && (
                    <Link
                      href={`/account/bookings/${b.id}/reschedule`}
                      className={buttonVariants({ variant: "outline" })}
                      aria-label={t.account.rescheduleLabel(describe(b))}
                    >
                      {t.account.reschedule}
                    </Link>
                  )}
                  <CancelBookingButton
                    bookingId={b.id}
                    label={t.account.cancelLabel(describe(b))}
                    texts={{ cancel: t.account.cancel, cancelling: t.account.cancelling }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {past.length > 0 && (
        <section className="grid gap-4" aria-labelledby="past-title">
          <h2 id="past-title" className="text-xl font-semibold">
            {t.account.past}
          </h2>
          <ul className="divide-y rounded-lg border">
            {past.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div className="grid gap-1">
                  <span className="font-medium">{serviceName(b)}</span>
                  <span className="text-sm text-muted-foreground">
                    {day(b.starts_at)}, {at(b.starts_at)} · {b.staff.name}
                  </span>
                </div>
                <span className="text-sm text-muted-foreground">{t.status[b.status]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap gap-3">
        <Link href="/book" className={buttonVariants({ size: "lg", className: "h-10" })}>
          {t.common.bookAppointment}
        </Link>
        <form action={signOut}>
          <Button type="submit" variant="outline" size="lg" className="h-10">
            {t.account.signOut}
          </Button>
        </form>
      </div>
    </div>
  );
}

/** Current time, read per request (never frozen into a prerendered page). */
async function currentTimeMs() {
  await io();
  return Date.now();
}
