import { io } from "next/cache";
import Link from "@/components/locale-link";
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
import { intlLocale } from "@/i18n/config";
import { titleIn } from "@/i18n/metadata";
import { getT } from "@/i18n/server";
import { getSalonTimeZone } from "@/lib/env";
import { formatCalendarChip, formatDate, formatPercent, formatPriceWhole } from "@/lib/format";
import { cn } from "@/lib/utils";
import { zonedDate } from "@/lib/zoned-time";
import { requireAdminArea } from "@/server/admin";
import { loadAnalyticsData } from "@/server/admin-analytics";

export const generateMetadata = titleIn((t) => t.admin.analytics.title);

const paramsSchema = z.object({
  days: z
    .enum(PERIOD_OPTIONS.map(String) as [string, ...string[]])
    .transform((d) => Number(d) as PeriodDays)
    .catch(30),
});

/** Short weekday names, Monday first: "Mon" / "пн". 2024-01-01 was a Monday. */
function weekdayNames(locale: Parameters<typeof intlLocale>[0]) {
  const format = new Intl.DateTimeFormat(intlLocale(locale), { weekday: "short", timeZone: "UTC" });
  return Array.from({ length: 7 }, (_, i) => format.format(new Date(Date.UTC(2024, 0, 1 + i))));
}

export default async function AnalyticsPage({
  searchParams,
}: PageProps<"/[lang]/admin/analytics">) {
  const context = await requireAdminArea();
  const { days } = paramsSchema.parse(await searchParams);
  const { locale, t } = await getT();
  const ta = t.admin.analytics;
  const WEEKDAYS = weekdayNames(locale);
  const price = (cents: number) => formatPriceWhole(cents, locale);
  const percent = (ratio: number) => formatPercent(ratio, locale);
  const hours = (minutes: number) =>
    (minutes / 60).toLocaleString(intlLocale(locale), {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
  const timeZone = getSalonTimeZone();
  await io();
  const today = zonedDate(new Date(), timeZone);
  const periods = periodsFor(days, today);

  const data = await loadAnalyticsData(context, periods, timeZone, locale);
  const current = inPeriod(data.bookings, periods.current, timeZone);
  const previous = inPeriod(data.bookings, periods.previous, timeZone);
  const now = summarize(current);
  const before = summarize(previous);
  const comparedTo = ta.previousDays(days);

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
      ? `${formatCalendarChip(b.start, locale).weekday}\n${Number(b.start.slice(8))}`
      : formatCalendarChip(b.start, locale).day;
  const bucketRange = (b: { start: string; end: string }) =>
    b.start === b.end
      ? formatDate(b.start, { locale })
      : `${formatDate(b.start, { year: false, locale })} – ${formatDate(b.end, { year: false, locale })}`;

  return (
    <>
      <div className="grid gap-1">
        <h1 className="text-3xl font-semibold tracking-tight">{ta.title}</h1>
        <p className="text-muted-foreground">
          {ta.subtitle(
            formatDate(periods.current.from, { locale }),
            formatDate(periods.current.to, { locale }),
            timeZone,
          )}
        </p>
      </div>

      {/* One filter row above everything it scopes. Plain links: shareable and no JavaScript needed. */}
      <nav aria-label={ta.period} className="flex flex-wrap gap-1">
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
            {ta.lastDays(option)}
          </Link>
        ))}
      </nav>

      <ChartTooltips>
        <div className="grid min-w-0 gap-6">
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile
              label={ta.revenue}
              value={price(now.revenueCents)}
              change={change(now.revenueCents, before.revenueCents)}
              upIsGood
              comparedTo={comparedTo}
            />
            <StatTile
              label={ta.bookings}
              value={String(now.bookings)}
              change={change(now.bookings, before.bookings)}
              upIsGood
              comparedTo={comparedTo}
            />
            <StatTile
              label={ta.cancellationRate}
              value={percent(now.cancellationRate)}
              change={change(now.cancellationRate, before.cancellationRate)}
              upIsGood={false}
              comparedTo={comparedTo}
            />
            <StatTile
              label={ta.noShowRate}
              value={percent(now.noShowRate)}
              change={change(now.noShowRate, before.noShowRate)}
              upIsGood={false}
              comparedTo={comparedTo}
            />
          </dl>

          <ChartCard
            id="revenue-title"
            title={ta.revenuePer[revenue.unit]}
            description={ta.revenueHint}
            table={
              <DataTable
                head={[
                  revenue.unit === "day" ? ta.dayCol : ta.weekCol,
                  ta.completedCol,
                  ta.revenueCol,
                ]}
                rows={revenue.buckets.map((b) => [
                  bucketRange(b),
                  b.completed,
                  price(b.revenueCents),
                ])}
              />
            }
          >
            <ColumnChart
              columns={revenue.buckets.map((b) => ({
                key: b.start,
                label: bucketLabel(b),
                tipLabel: ta.completedCount(bucketRange(b), b.completed),
                value: b.revenueCents,
              }))}
              formatValue={price}
            />
          </ChartCard>

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard
              id="services-title"
              title={ta.popular}
              description={ta.popularHint}
              table={
                <DataTable
                  head={[ta.serviceCol, ta.bookingsCol]}
                  rows={services.map((s) => [s.serviceName, s.count])}
                />
              }
            >
              {services.length === 0 ? (
                <p className="text-sm text-muted-foreground">{ta.empty}</p>
              ) : (
                <RankedBars
                  rows={services.map((s) => ({
                    label: s.serviceName,
                    value: s.count,
                    tipLabel: ta.serviceTip(s.serviceName),
                  }))}
                  formatValue={String}
                />
              )}
            </ChartCard>

            <ChartCard
              id="utilisation-title"
              title={ta.utilisation}
              description={ta.utilisationHint}
              table={
                <DataTable
                  head={[ta.specialistCol, ta.bookedCol, ta.workingCol, ta.utilisationCol]}
                  rows={staffLoad.map((s) => [
                    s.name,
                    hours(s.bookedMin),
                    hours(s.workingMin),
                    percent(s.ratio),
                  ])}
                />
              }
            >
              <MeterList
                rows={staffLoad.map((s) => ({
                  label: s.name,
                  ratio: s.ratio,
                  figure: percent(s.ratio),
                  tipLabel: ta.utilisationTip(s.name, hours(s.bookedMin), hours(s.workingMin)),
                }))}
              />
            </ChartCard>
          </div>

          <ChartCard
            id="busiest-title"
            title={ta.busiest}
            description={ta.busiestHint}
            table={
              <DataTable
                head={[ta.dayCol, ...heat.hours.map((h) => `${h}:00`)]}
                rows={heat.cells.map((row, i) => [WEEKDAYS[i], ...row.map((c) => c.count)])}
              />
            }
          >
            {heat.hours.length === 0 ? (
              <p className="text-sm text-muted-foreground">{ta.empty}</p>
            ) : (
              <Heatmap
                rows={WEEKDAYS.map((label, i) => ({ key: i + 1, label }))}
                columns={heat.hours.map((h) => ({ key: h, label: String(h) }))}
                max={heat.max}
                cell={(weekday, hour) => {
                  const count = heat.cells[weekday - 1][heat.hours.indexOf(hour)].count;
                  return {
                    count,
                    tipValue: ta.bookingsCount(count),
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
