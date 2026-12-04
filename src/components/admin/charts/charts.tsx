import type { ReactNode } from "react";

import { getT } from "@/i18n/server";
import { heatStep, niceTicks } from "@/lib/chart-scale";
import { cn } from "@/lib/utils";

/*
 * Small, dependency-free charts for the admin analytics page, rendered on the server as HTML.
 * Specs: one hue (no legend needed for a single series), bars ≤ 24px with a 4px rounded data end
 * and a square baseline, hairline solid gridlines, text in text colours (never the series colour),
 * a tooltip on every mark (see ChartTooltips) and a table view under every chart.
 */

/** Hover/focus target with the same text for the tooltip and for screen readers. */
function tipProps(value: string, label: string) {
  return {
    tabIndex: 0,
    "data-tip-value": value,
    "data-tip-label": label,
    "aria-label": `${label}: ${value}`,
    role: "img",
  } as const;
}

const markFocus =
  "outline-none transition-[filter] hover:brightness-110 focus-visible:ring-3 focus-visible:ring-ring/50";

export async function ChartCard({
  id,
  title,
  description,
  children,
  table,
}: {
  /** Unique id for the heading (titles can be in any language, so not derived from them). */
  id: string;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  /** The same numbers as a table: always reachable without hovering. */
  table: ReactNode;
}) {
  const { t } = await getT();
  return (
    <section
      aria-labelledby={id}
      className="grid min-w-0 content-start gap-4 rounded-lg border p-4 sm:p-5"
    >
      <div className="grid gap-1">
        <h2 id={id} className="font-semibold">
          {title}
        </h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground underline-offset-4 hover:underline">
          {t.admin.analytics.showTable}
        </summary>
        <div className="mt-3 min-w-0 overflow-x-auto">{table}</div>
      </details>
    </section>
  );
}

export function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="w-full text-left tabular-nums">
      <thead className="text-muted-foreground">
        <tr>
          {head.map((h, i) => (
            <th key={h} scope="col" className={cn("py-1 pr-4 font-medium", i > 0 && "text-right")}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={String(row[0])} className="border-t">
            {row.map((cell, i) =>
              i === 0 ? (
                <th key={i} scope="row" className="py-1 pr-4 font-normal">
                  {cell}
                </th>
              ) : (
                <td key={i} className="py-1 pr-4 text-right">
                  {cell}
                </td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** KPI tile: label, value, change against the previous period (sign + arrow + word, not colour alone). */
export async function StatTile({
  label,
  value,
  change,
  upIsGood,
  comparedTo,
}: {
  label: string;
  value: string;
  /** Relative change, or null when the previous period had nothing to compare with. */
  change: number | null;
  upIsGood: boolean;
  comparedTo: string;
}) {
  const { t } = await getT();
  const ta = t.admin.analytics;
  const flat = change === null || Math.abs(change) < 0.005;
  const good = !flat && change! > 0 === upIsGood;
  return (
    <div className="grid content-start gap-1 rounded-lg border p-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-3xl font-semibold">{value}</dd>
      <dd
        className={cn(
          "text-sm",
          flat && "text-muted-foreground",
          !flat && good && "text-[var(--viz-up-good)]",
          !flat && !good && "text-destructive",
        )}
      >
        {change === null
          ? ta.noData(comparedTo)
          : flat
            ? ta.noChange(comparedTo)
            : ta.changeVs(
                `${change > 0 ? "▲ +" : "▼ −"}${Math.round(Math.abs(change) * 100)}%`,
                comparedTo,
              )}
      </dd>
    </div>
  );
}

/** Single-series column chart with a clean value axis. */
export function ColumnChart({
  columns,
  formatValue,
  formatTick = formatValue,
}: {
  columns: { key: string; label: string; tipLabel: string; value: number }[];
  formatValue: (value: number) => string;
  formatTick?: (value: number) => string;
}) {
  const ticks = niceTicks(Math.max(0, ...columns.map((c) => c.value)));
  const top = ticks.at(-1)!;
  const peak = columns.reduce((best, c) => (c.value > best.value ? c : best), columns[0]);
  const dense = columns.length > 8;

  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-2">
      {/* Value axis */}
      <div className="relative h-44 w-12 text-right text-xs text-muted-foreground tabular-nums">
        {ticks.map((t) => (
          <span
            key={t}
            className="absolute right-0 translate-y-1/2"
            style={{ bottom: `${(t / top) * 100}%` }}
          >
            {formatTick(t)}
          </span>
        ))}
      </div>
      <div className="relative h-44">
        {ticks.map((t) => (
          <div
            key={t}
            aria-hidden
            className={cn(
              "absolute inset-x-0 border-t",
              t === 0 ? "border-[var(--viz-axis)]" : "border-[var(--viz-grid)]",
            )}
            style={{ bottom: `${(t / top) * 100}%` }}
          />
        ))}
        <div className="absolute inset-0 flex items-end">
          {columns.map((c) => (
            <div key={c.key} className="relative flex h-full flex-1 items-end justify-center">
              {c === peak && c.value > 0 && (
                <span
                  className="absolute text-xs font-medium tabular-nums"
                  style={{ bottom: `calc(${(c.value / top) * 100}% + 4px)` }}
                >
                  {formatValue(c.value)}
                </span>
              )}
              <div
                {...tipProps(formatValue(c.value), c.tipLabel)}
                className={cn(
                  "w-[60%] max-w-6 min-w-1.5 rounded-t-[4px] bg-[var(--viz-series)]",
                  markFocus,
                )}
                // A zero still gets a 1px stub so the column can be hovered and focused.
                style={{ height: c.value > 0 ? `${(c.value / top) * 100}%` : "1px" }}
              />
            </div>
          ))}
        </div>
      </div>
      <div />
      <div className="flex pt-1.5 text-center text-xs text-muted-foreground">
        {columns.map((c, i) => (
          <span
            key={c.key}
            className={cn(
              "flex-1 overflow-hidden whitespace-pre-line",
              dense && i % 2 === 1 && "max-sm:invisible",
            )}
          >
            {c.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Ranked horizontal bars, largest first, one hue, value at the bar tip. */
export function RankedBars({
  rows,
  formatValue,
}: {
  rows: { label: string; value: number; tipLabel: string }[];
  formatValue: (value: number) => string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="grid gap-2.5">
      {rows.map((r) => (
        <li key={r.label} className="grid gap-1 sm:grid-cols-[10rem_1fr] sm:items-center sm:gap-3">
          <span className="truncate text-sm">{r.label}</span>
          <span className="flex items-center gap-2">
            <span
              {...tipProps(formatValue(r.value), r.tipLabel)}
              className={cn("h-4 rounded-r-[4px] bg-[var(--viz-series)]", markFocus)}
              style={{ width: `${Math.max(1, (r.value / max) * 85)}%` }}
            />
            <span className="text-sm tabular-nums">{formatValue(r.value)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** One meter per row: a name, a bar on a lighter track of the same hue, and the figure. */
export function MeterList({
  rows,
}: {
  rows: { label: string; ratio: number; figure: string; tipLabel: string }[];
}) {
  return (
    <ul className="grid gap-3">
      {rows.map((r) => (
        <li
          key={r.label}
          className="grid gap-1 sm:grid-cols-[10rem_1fr_3.5rem] sm:items-center sm:gap-3"
        >
          <span className="truncate text-sm">{r.label}</span>
          <span
            {...tipProps(r.figure, r.tipLabel)}
            className={cn("h-2 overflow-hidden rounded-full bg-[var(--viz-track)]", markFocus)}
          >
            <span
              className="block h-full rounded-full bg-[var(--viz-series)]"
              style={{ width: `${r.ratio * 100}%` }}
            />
          </span>
          <span className="text-sm tabular-nums sm:text-right">{r.figure}</span>
        </li>
      ))}
    </ul>
  );
}

const heatClass = [
  "bg-[var(--viz-empty)]",
  "bg-[var(--viz-heat-1)]",
  "bg-[var(--viz-heat-2)]",
  "bg-[var(--viz-heat-3)]",
  "bg-[var(--viz-heat-4)]",
  "bg-[var(--viz-heat-5)]",
] as const;

/** Weekday × hour grid, one hue light → dark, with a "fewer → more" key. */
export async function Heatmap({
  rows,
  columns,
  max,
  cell,
}: {
  rows: { key: number; label: string }[];
  columns: { key: number; label: string }[];
  max: number;
  cell: (row: number, column: number) => { count: number; tipLabel: string; tipValue: string };
}) {
  const { t } = await getT();
  return (
    <div className="grid gap-3">
      <div className="min-w-0 overflow-x-auto">
        <div
          className="grid min-w-[28rem] gap-[2px] text-xs text-muted-foreground"
          style={{ gridTemplateColumns: `2.5rem repeat(${columns.length}, minmax(0, 1fr))` }}
        >
          <span />
          {columns.map((c) => (
            <span key={c.key} className="pb-1 text-center tabular-nums">
              {c.label}
            </span>
          ))}
          {rows.map((r) => (
            <div key={r.key} className="contents">
              <span className="self-center">{r.label}</span>
              {columns.map((c) => {
                const v = cell(r.key, c.key);
                return (
                  <span
                    key={c.key}
                    {...tipProps(v.tipValue, v.tipLabel)}
                    className={cn(
                      "h-7 rounded-[4px]",
                      heatClass[heatStep(v.count, max)],
                      markFocus,
                    )}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground" aria-hidden>
        {t.admin.analytics.fewer}
        {heatClass.map((c) => (
          <span key={c} className={cn("size-3.5 rounded-[3px]", c)} />
        ))}
        {t.admin.analytics.more}
      </div>
    </div>
  );
}
