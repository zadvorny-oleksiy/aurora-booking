import { io } from "next/cache";
import Link from "@/components/locale-link";

import { BookingRow } from "@/components/admin/booking-row";
import { buttonVariants } from "@/components/ui/button";
import { dayRangeUtc, weekStart } from "@/lib/admin-dates";
import { titleIn } from "@/i18n/metadata";
import { getT } from "@/i18n/server";
import { getSalonTimeZone } from "@/lib/env";
import { formatDate } from "@/lib/format";
import { addDays, zonedDate } from "@/lib/zoned-time";
import { requireAdminArea } from "@/server/admin";
import { listBookings } from "@/server/admin-bookings";

export const generateMetadata = titleIn((t) => t.admin.dashboard.title);

export default async function AdminDashboard() {
  const context = await requireAdminArea();
  const { locale, t } = await getT();
  const timeZone = getSalonTimeZone();
  await io();
  const today = zonedDate(new Date(), timeZone);
  const monday = weekStart(today);
  const week = dayRangeUtc(monday, addDays(monday, 6), timeZone);

  const [todays, thisWeek, cancellations] = await Promise.all([
    listBookings(context, dayRangeUtc(today, today, timeZone)),
    listBookings(context, week),
    context.supabase
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .gte("cancelled_at", week.start)
      .lt("cancelled_at", week.end),
  ]);
  if (cancellations.error) throw cancellations.error;

  const stats = [
    { label: t.admin.dashboard.todayCount, value: todays.length },
    { label: t.admin.dashboard.weekCount, value: thisWeek.length },
    { label: t.admin.dashboard.cancellations, value: cancellations.count ?? 0 },
  ];

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <h1 className="text-3xl font-semibold tracking-tight">{t.admin.dashboard.title}</h1>
          <p className="text-muted-foreground">{formatDate(today, { locale })}</p>
        </div>
        {context.canWrite && (
          <Link href="/admin/bookings/new" className={buttonVariants({ size: "lg" })}>
            {t.admin.nav.newBooking}
          </Link>
        )}
      </div>

      <dl className="grid gap-3 sm:grid-cols-3">
        {stats.map(({ label, value }) => (
          <div key={label} className="grid gap-1 rounded-lg border p-4">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-3xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <section className="grid gap-3" aria-labelledby="today-title">
        <div className="flex items-center justify-between gap-4">
          <h2 id="today-title" className="text-xl font-semibold">
            {t.admin.dashboard.today}
          </h2>
          <Link
            href={`/admin/calendar?view=day&date=${today}`}
            className="text-sm underline underline-offset-4"
          >
            {t.admin.dashboard.openCalendar}
          </Link>
        </div>
        {todays.length === 0 ? (
          <p className="text-muted-foreground">{t.admin.dashboard.noneToday}</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {todays.map((booking) => (
              <li key={booking.id}>
                <BookingRow booking={booking} timeZone={timeZone} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
