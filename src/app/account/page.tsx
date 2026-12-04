import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { signOut } from "@/app/(auth)/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { bookingRules } from "@/lib/booking-rules";
import { getSalonTimeZone } from "@/lib/env";
import { formatDate, formatTime } from "@/lib/format";
import type { Enums } from "@/lib/supabase/database.types";
import { zonedDate } from "@/lib/zoned-time";
import { createClient } from "@/server/supabase";

import { CancelBookingButton } from "./cancel-button";

export const metadata: Metadata = { title: "My account" };

const roleLabels: Record<Enums<"user_role">, string> = {
  customer: "Customer",
  admin: "Administrator",
  demo_admin: "Demo admin (read-only)",
};

const statusLabels: Record<Enums<"booking_status">, string> = {
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No-show",
};

export default function AccountPage() {
  return (
    <main className="mx-auto grid w-full max-w-2xl flex-1 content-start gap-6 px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="text-3xl font-semibold tracking-tight">My account</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <AccountDetails />
      </Suspense>
    </main>
  );
}

async function AccountDetails() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth) redirect("/login?next=/account");

  // RLS guarantees both queries return only the signed-in user's own rows.
  const [{ data: profile }, { data: bookings, error }] = await Promise.all([
    supabase.from("profiles").select("full_name, role").eq("id", auth.claims.sub).single(),
    supabase
      .from("bookings")
      .select("id, status, starts_at, ends_at, reschedule_count, services(name), staff(name)")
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

  const describe = (b: (typeof bookings)[number]) =>
    `${b.services.name} with ${b.staff.name}, ${formatDate(zonedDate(new Date(b.starts_at), timeZone))} at ${formatTime(b.starts_at, timeZone)}`;

  return (
    <div className="grid gap-10">
      <dl className="grid gap-4 rounded-lg border p-6 sm:grid-cols-[8rem_1fr]">
        <dt className="text-sm text-muted-foreground">Name</dt>
        <dd>{profile?.full_name ?? "—"}</dd>
        <dt className="text-sm text-muted-foreground">Email</dt>
        <dd>{auth.claims.email}</dd>
        <dt className="text-sm text-muted-foreground">Role</dt>
        <dd>{profile ? roleLabels[profile.role] : "—"}</dd>
      </dl>

      <section className="grid gap-4" aria-labelledby="upcoming-title">
        <h2 id="upcoming-title" className="text-xl font-semibold">
          Upcoming bookings
        </h2>
        {upcoming.length === 0 ? (
          <p className="text-muted-foreground">
            No upcoming bookings.{" "}
            <Link href="/book" className="font-medium text-foreground underline underline-offset-4">
              Book an appointment
            </Link>
          </p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {upcoming.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div className="grid gap-1">
                  <span className="font-medium">{b.services.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {formatDate(zonedDate(new Date(b.starts_at), timeZone))},{" "}
                    {formatTime(b.starts_at, timeZone)}–{formatTime(b.ends_at, timeZone)} ·{" "}
                    {b.staff.name}
                  </span>
                </div>
                <div className="flex flex-wrap items-start gap-2">
                  {b.reschedule_count < bookingRules.maxReschedules && (
                    <Link
                      href={`/account/bookings/${b.id}/reschedule`}
                      className={buttonVariants({ variant: "outline" })}
                      aria-label={`Reschedule ${describe(b)}`}
                    >
                      Reschedule
                    </Link>
                  )}
                  <CancelBookingButton bookingId={b.id} label={describe(b)} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {past.length > 0 && (
        <section className="grid gap-4" aria-labelledby="past-title">
          <h2 id="past-title" className="text-xl font-semibold">
            Past and cancelled
          </h2>
          <ul className="divide-y rounded-lg border">
            {past.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div className="grid gap-1">
                  <span className="font-medium">{b.services.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {formatDate(zonedDate(new Date(b.starts_at), timeZone))},{" "}
                    {formatTime(b.starts_at, timeZone)} · {b.staff.name}
                  </span>
                </div>
                <span className="text-sm text-muted-foreground">{statusLabels[b.status]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap gap-3">
        <Link href="/book" className={buttonVariants({ size: "lg", className: "h-10" })}>
          Book an appointment
        </Link>
        <form action={signOut}>
          <Button type="submit" variant="outline" size="lg" className="h-10">
            Sign out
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
