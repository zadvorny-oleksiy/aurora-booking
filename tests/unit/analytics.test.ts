import { describe, expect, it } from "vitest";

import {
  busyHeatmap,
  change,
  inPeriod,
  periodsFor,
  revenueBuckets,
  serviceRanking,
  summarize,
  utilisation,
  type AnalyticsBooking,
} from "@/lib/analytics";

const KYIV = "Europe/Kyiv";
const OLIVIA = "olivia";

function booking(
  startsAt: string,
  status: AnalyticsBooking["status"] = "completed",
  extra: Partial<AnalyticsBooking> = {},
): AnalyticsBooking {
  return {
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + 60 * 60_000).toISOString(),
    status,
    priceCents: 4500,
    serviceName: "Women's haircut",
    staffId: OLIVIA,
    ...extra,
  };
}

describe("periodsFor", () => {
  it("covers the last N days including today, and the N days before", () => {
    expect(periodsFor(7, "2026-12-04")).toEqual({
      current: { from: "2026-11-28", to: "2026-12-04", days: 7 },
      previous: { from: "2026-11-21", to: "2026-11-27", days: 7 },
    });
  });
});

describe("inPeriod", () => {
  it("uses the salon's calendar day, not the UTC day", () => {
    // 23:30 UTC on 27 Nov is already 01:30 on 28 Nov in Kyiv.
    const late = booking("2026-11-27T23:30:00Z");
    const { current, previous } = periodsFor(7, "2026-12-04");
    expect(inPeriod([late], current, KYIV)).toHaveLength(1);
    expect(inPeriod([late], previous, KYIV)).toHaveLength(0);
  });
});

describe("summarize", () => {
  it("counts revenue from completed bookings only", () => {
    const s = summarize([
      booking("2026-12-01T08:00:00Z"),
      booking("2026-12-01T10:00:00Z", "no_show"),
      booking("2026-12-01T12:00:00Z", "cancelled"),
      booking("2026-12-02T08:00:00Z", "confirmed"),
    ]);
    expect(s).toEqual({
      revenueCents: 4500,
      bookings: 3,
      cancellationRate: 0.25,
      noShowRate: 1 / 3,
    });
  });

  it("is all zeros for an empty period (no division by zero)", () => {
    expect(summarize([])).toEqual({
      revenueCents: 0,
      bookings: 0,
      cancellationRate: 0,
      noShowRate: 0,
    });
  });
});

describe("revenueBuckets", () => {
  it("groups by day for a week", () => {
    const { current } = periodsFor(7, "2026-12-04");
    const { unit, buckets } = revenueBuckets(
      [booking("2026-12-04T08:00:00Z"), booking("2026-12-04T10:00:00Z", "cancelled")],
      current,
      KYIV,
    );
    expect(unit).toBe("day");
    expect(buckets).toHaveLength(7);
    expect(buckets.at(-1)).toEqual({
      start: "2026-12-04",
      end: "2026-12-04",
      revenueCents: 4500,
      completed: 1,
    });
  });

  it("groups by Monday–Sunday week for a month, clipping partial weeks to the period", () => {
    const { current } = periodsFor(30, "2026-12-04"); // Thu 5 Nov … Fri 4 Dec
    const { unit, buckets } = revenueBuckets([booking("2026-11-05T08:00:00Z")], current, KYIV);
    expect(unit).toBe("week");
    expect(buckets[0]).toMatchObject({
      start: "2026-11-05",
      end: "2026-11-08",
      revenueCents: 4500,
    });
    expect(buckets.at(-1)).toMatchObject({ start: "2026-11-30", end: "2026-12-04" });
    expect(buckets).toHaveLength(5);
  });
});

describe("serviceRanking", () => {
  it("ranks services by bookings, ignoring cancelled ones", () => {
    expect(
      serviceRanking([
        booking("2026-12-01T08:00:00Z", "completed", { serviceName: "Manicure" }),
        booking("2026-12-01T09:00:00Z", "cancelled", { serviceName: "Manicure" }),
        booking("2026-12-01T10:00:00Z"),
        booking("2026-12-01T11:00:00Z", "confirmed"),
      ]),
    ).toEqual([
      { serviceName: "Women's haircut", count: 2 },
      { serviceName: "Manicure", count: 1 },
    ]);
  });
});

describe("busyHeatmap", () => {
  it("places bookings by salon weekday and hour", () => {
    // Monday 30 Nov 2026, 07:15 UTC = 09:15 in Kyiv.
    const { hours, cells, max } = busyHeatmap(
      [booking("2026-11-30T07:15:00Z"), booking("2026-11-30T07:45:00Z")],
      KYIV,
    );
    expect(hours).toEqual([9]);
    expect(cells[0][0]).toEqual({ weekday: 1, hour: 9, count: 2 });
    expect(max).toBe(2);
  });

  it("is empty without bookings", () => {
    expect(busyHeatmap([], KYIV)).toMatchObject({ hours: [], max: 0 });
  });
});

describe("utilisation", () => {
  const staff = [{ id: OLIVIA, name: "Olivia Hart" }];
  const hours = [
    // Monday 09:00–13:00 and 14:00–18:00 (lunch in between).
    { staffId: OLIVIA, weekday: 1, startTime: "09:00", endTime: "13:00" },
    { staffId: OLIVIA, weekday: 1, startTime: "14:00", endTime: "18:00" },
  ];
  const monday = { from: "2026-11-30", to: "2026-11-30", days: 1 };

  it("divides booked time by working time", () => {
    const [row] = utilisation(
      [booking("2026-11-30T07:00:00Z"), booking("2026-11-30T08:00:00Z", "cancelled")],
      staff,
      hours,
      [],
      monday,
      KYIV,
    );
    expect(row).toMatchObject({ bookedMin: 60, workingMin: 480, ratio: 0.125 });
  });

  it("subtracts time off from working time", () => {
    const [row] = utilisation(
      [],
      staff,
      hours,
      [{ staffId: OLIVIA, startsAt: "2026-11-30T12:00:00Z", endsAt: "2026-11-30T22:00:00Z" }],
      monday,
      KYIV,
    );
    // Off from 14:00 Kyiv: the whole afternoon interval is gone.
    expect(row.workingMin).toBe(240);
  });
});

describe("change", () => {
  it("is relative, or null without a baseline", () => {
    expect(change(150, 100)).toBe(0.5);
    expect(change(5, 0)).toBeNull();
  });
});
