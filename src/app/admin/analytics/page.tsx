import { io } from "next/cache";
import Link from "next/link";
import { z } from "zod";

import { ChartTooltips } from "@/components/admin/charts/chart-tooltips";
import {
  ChartCard,
  ColumnChart,
  DataTable,
  Heatmap,
  MeterList,
  RankedBars,
  StatTile,
} from "@/components/admin/charts/charts";
import {
  busyHeatmap,
  change,
  inPeriod,
  PERIOD_OPTIONS,
  periodsFor,
  revenueBuckets,
  serviceRanking,
  summarize,
  utilisation,
  type PeriodDays,
} from "@/lib/analytics";
import { getSalonTimeZone } from "@/lib/env";
import { formatCalendarChip, formatDate, formatPercent, formatPriceWhole } from "@/lib/format";
import { cn } from "@/lib/utils";
import { zonedDate } from "@/lib/zoned-time";
import { requireAdminArea } from "@/server/admin";
import { loadAnalyticsData } from "@/server/admin-analytics";

export const metadata = { title: "Analytics" };

const paramsSchema = z.object({
  days: z
    .enum(PERIOD_OPTIONS.map(String) as [string, ...string[]])
    .transform((d) => Number(d) as PeriodDays)
    .catch(30),
});

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default async function AnalyticsPage({ searchParams }: PageProps<"/admin/analytics">) {
  const context = await requireAdminArea();
  const { days } = paramsSchema.parse(await searchParams);
  const timeZone = getSalonTimeZone();
  await io();
  const today = zonedDate(new Date(), timeZone);
  const periods = periodsFor(days, today);

  const data = await loadAnalyticsData(context, periods, timeZone);
  const current = inPeriod(data.bookings, periods.current, timeZone);
  const previous = inPeriod(data.bookings, periods.previous, timeZone);
  const now = summarize(current);
  const before = summarize(previous);
  const comparedTo = `previous ${days} days`;

  const revenue = revenueBuckets(current, periods.current, timeZone);
  const services = serviceRanking(current);
  const heat = busyHeatmap(current, timeZone);
  const staffLoad = utilisation(
    current,
    data.staff,
    data.hours,
    data.timeOff,
    periods.current,
    timeZone,
  );

  const bucketLabel = (b: { start: string; end: string }) =>
    revenue.unit === "day"
      ? `${formatCalendarChip(b.start).weekday}\n${Number(b.start.slice(8))}`
      : formatCalendarChip(b.start).day;
  const bucketRange = (b: { start: string; end: string }) =>
    b.start === b.end
      ? formatDate(b.start)
      : `${formatDate(b.start, { year: false })} – ${formatDate(b.end, { year: false })}`;

  return (
    <>
      <div className="grid gap-1">
        <h1 className="text-3xl font-semibold tracking-tight">Analytics</h1>
        <p className="text-muted-foreground">
          {formatDate(periods.current.from)} – {formatDate(periods.current.to)} · salon time (
          {timeZone})
        </p>
      </div>

      {/* One filter row above everything it scopes. Plain links: shareable and no JavaScript needed. */}
      <nav aria-label="Period" className="flex flex-wrap gap-1">
        {PERIOD_OPTIONS.map((option) => (
          <Link
            key={option}
            href={`/admin/analytics?days=${option}`}
            aria-current={option === days ? "page" : undefined}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
              option === days && "border-primary bg-muted",
            )}
          >
            Last {option} days
          </Link>
        ))}
      </nav>

      <ChartTooltips>
        <div className="grid min-w-0 gap-6">
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile
              label="Revenue (completed)"
              value={formatPriceWhole(now.revenueCents)}
              change={change(now.revenueCents, before.revenueCents)}
              upIsGood
              comparedTo={comparedTo}
            />
            <StatTile
              label="Bookings"
              value={String(now.bookings)}
              change={change(now.bookings, before.bookings)}
              upIsGood
              comparedTo={comparedTo}
            />
            <StatTile
              label="Cancellation rate"
              value={formatPercent(now.cancellationRate)}
              change={change(now.cancellationRate, before.cancellationRate)}
              upIsGood={false}
              comparedTo={comparedTo}
            />
            <StatTile
              label="No-show rate"
              value={formatPercent(now.noShowRate)}
              change={change(now.noShowRate, before.noShowRate)}
              upIsGood={false}
              comparedTo={comparedTo}
            />
          </dl>

          <ChartCard
            title={`Revenue per ${revenue.unit}`}
            description="Completed bookings only, at the service's price."
            table={
              <DataTable
                head={[revenue.unit === "day" ? "Day" : "Week", "Completed", "Revenue"]}
                rows={revenue.buckets.map((b) => [
                  bucketRange(b),
                  b.completed,
                  formatPriceWhole(b.revenueCents),
                ])}
              />
            }
          >
            <ColumnChart
              columns={revenue.buckets.map((b) => ({
                key: b.start,
                label: bucketLabel(b),
                tipLabel: `${bucketRange(b)} · ${b.completed} completed`,
                value: b.revenueCents,
              }))}
              formatValue={formatPriceWhole}
            />
          </ChartCard>

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard
              title="Popular services"
              description="Bookings per service, cancelled ones excluded."
              table={
                <DataTable
                  head={["Service", "Bookings"]}
                  rows={services.map((s) => [s.serviceName, s.count])}
                />
              }
            >
              {services.length === 0 ? (
                <p className="text-sm text-muted-foreground">No bookings in this period.</p>
              ) : (
                <RankedBars
                  rows={services.map((s) => ({
                    label: s.serviceName,
                    value: s.count,
                    tipLabel: `${s.serviceName} · bookings`,
                  }))}
                  formatValue={String}
                />
              )}
            </ChartCard>

            <ChartCard
              title="Specialist utilisation"
              description="Booked time ÷ working time (working hours minus time off)."
              table={
                <DataTable
                  head={["Specialist", "Booked h", "Working h", "Utilisation"]}
                  rows={staffLoad.map((s) => [
                    s.name,
                    (s.bookedMin / 60).toFixed(1),
                    (s.workingMin / 60).toFixed(1),
                    formatPercent(s.ratio),
                  ])}
                />
              }
            >
              <MeterList
                rows={staffLoad.map((s) => ({
                  label: s.name,
                  ratio: s.ratio,
                  figure: formatPercent(s.ratio),
                  tipLabel: `${s.name} · ${(s.bookedMin / 60).toFixed(1)} of ${(s.workingMin / 60).toFixed(1)} working hours booked`,
                }))}
              />
            </ChartCard>
          </div>

          <ChartCard
            title="Busiest times"
            description="Bookings by the hour they start, cancelled ones excluded. Darker = busier."
            table={
              <DataTable
                head={["Day", ...heat.hours.map((h) => `${h}:00`)]}
                rows={heat.cells.map((row, i) => [WEEKDAYS[i], ...row.map((c) => c.count)])}
              />
            }
          >
            {heat.hours.length === 0 ? (
              <p className="text-sm text-muted-foreground">No bookings in this period.</p>
            ) : (
              <Heatmap
                rows={WEEKDAYS.map((label, i) => ({ key: i + 1, label }))}
                columns={heat.hours.map((h) => ({ key: h, label: String(h) }))}
                max={heat.max}
                cell={(weekday, hour) => {
                  const count = heat.cells[weekday - 1][heat.hours.indexOf(hour)].count;
                  return {
                    count,
                    tipValue: `${count} ${count === 1 ? "booking" : "bookings"}`,
                    tipLabel: `${WEEKDAYS[weekday - 1]}, ${hour}:00–${hour + 1}:00`,
                  };
                }}
              />
            )}
          </ChartCard>
        </div>
      </ChartTooltips>
    </>
  );
}
