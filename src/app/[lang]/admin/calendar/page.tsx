import { io } from "next/cache";
import Link from "@/components/locale-link";
import { z } from "zod";

import { BookingRow } from "@/components/admin/booking-row";
import { buttonVariants } from "@/components/ui/button";
import { dayRangeUtc, weekStart } from "@/lib/admin-dates";
import { titleIn } from "@/i18n/metadata";
import { getT } from "@/i18n/server";
import { getSalonTimeZone } from "@/lib/env";
import { formatCalendarChip, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { addDays, zonedDate } from "@/lib/zoned-time";
import { requireAdminArea } from "@/server/admin";
import { listBookings } from "@/server/admin-bookings";

export const generateMetadata = titleIn((t) => t.admin.calendar.title);

const paramsSchema = z.object({
  view: z.enum(["day", "week"]).catch("week"),
  date: z.iso.date().optional().catch(undefined),
  staff: z.uuid().optional().catch(undefined),
});

export default async function CalendarPage({ searchParams }: PageProps<"/[lang]/admin/calendar">) {
  const context = await requireAdminArea();
  const params = paramsSchema.parse(await searchParams);
  const { locale, t } = await getT();
  const tc = t.admin.calendar;
  const timeZone = getSalonTimeZone();
  await io();
  const today = zonedDate(new Date(), timeZone);
  const date = params.date ?? today;

  const days =
    params.view === "day"
      ? [date]
      : Array.from({ length: 7 }, (_, i) => addDays(weekStart(date), i));
  const step = params.view === "day" ? 1 : 7;

  const [bookings, staffResult] = await Promise.all([
    listBookings(context, dayRangeUtc(days[0], days.at(-1)!, timeZone), {
      staffId: params.staff,
      includeCancelled: true,
    }),
    context.supabase.from("staff").select("id, name").order("name"),
  ]);
  if (staffResult.error) throw staffResult.error;
  const staff = staffResult.data;

  const href = (changes: Partial<{ view: string; date: string; staff: string | undefined }>) => {
    const next = { view: params.view, date, staff: params.staff, ...changes };
    const query = new URLSearchParams({ view: next.view, date: next.date });
    if (next.staff) query.set("staff", next.staff);
    return `/admin/calendar?${query}`;
  };
  const bookingsOn = (day: string) =>
    bookings.filter((b) => zonedDate(new Date(b.starts_at), timeZone) === day);

  const title =
    params.view === "day"
      ? formatDate(date, { locale })
      : `${formatDate(days[0], { year: false, locale })} – ${formatDate(days[6], { locale })}`;

  return (
    <>
      <div className="grid gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">{tc.title}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border p-0.5" role="group" aria-label={tc.view}>
            {(["day", "week"] as const).map((view) => (
              <Link
                key={view}
                href={href({ view })}
                aria-current={params.view === view ? "page" : undefined}
                className={buttonVariants({
                  variant: params.view === view ? "secondary" : "ghost",
                })}
              >
                {tc[view]}
              </Link>
            ))}
          </div>
          <Link
            href={href({ date: addDays(date, -step) })}
            className={buttonVariants({ variant: "outline" })}
            aria-label={tc.previous[params.view]}
          >
            ←
          </Link>
          <Link href={href({ date: today })} className={buttonVariants({ variant: "outline" })}>
            {tc.today}
          </Link>
          <Link
            href={href({ date: addDays(date, step) })}
            className={buttonVariants({ variant: "outline" })}
            aria-label={tc.next[params.view]}
          >
            →
          </Link>
          <p className="font-medium" aria-live="polite">
            {title}
          </p>
        </div>
        <nav aria-label={tc.filter} className="flex flex-wrap gap-2">
          {[{ id: undefined, name: tc.all }, ...staff].map((member) => (
            <Link
              key={member.id ?? "all"}
              href={href({ staff: member.id })}
              aria-current={params.staff === member.id ? "true" : undefined}
              className={buttonVariants({
                variant: params.staff === member.id ? "default" : "outline",
                size: "sm",
              })}
            >
              {member.name}
            </Link>
          ))}
        </nav>
      </div>

      {params.view === "week" ? (
        <ol className="grid gap-3 lg:grid-cols-7">
          {days.map((day) => {
            const list = bookingsOn(day);
            const chip = formatCalendarChip(day, locale);
            return (
              <li key={day} className="grid content-start gap-2">
                <h2 className={cn("text-sm font-medium", day === today && "text-primary")}>
                  <Link href={href({ view: "day", date: day })} className="hover:underline">
                    {chip.weekday} {chip.day}
                    {day === today && tc.todayMark}
                  </Link>
                </h2>
                {list.length === 0 ? (
                  <p className="text-sm text-muted-foreground">—</p>
                ) : (
                  <ul className="grid gap-2">
                    {list.map((booking) => (
                      <li key={booking.id}>
                        <BookingRow booking={booking} timeZone={timeZone} compact />
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {staff
            .filter((member) => !params.staff || member.id === params.staff)
            .map((member) => {
              const list = bookingsOn(date).filter((b) => b.staff_id === member.id);
              return (
                <section key={member.id} className="grid content-start gap-2">
                  <h2 className="font-medium">{member.name}</h2>
                  {list.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{tc.none}</p>
                  ) : (
                    <ul className="grid gap-2">
                      {list.map((booking) => (
                        <li key={booking.id}>
                          <BookingRow booking={booking} timeZone={timeZone} showStaff={false} />
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
        </div>
      )}
    </>
  );
}
