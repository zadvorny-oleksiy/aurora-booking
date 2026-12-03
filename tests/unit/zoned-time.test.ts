import { describe, expect, it } from "vitest";

import {
  formatCalendarChip,
  formatDate,
  formatDuration,
  formatPrice,
  formatTime,
} from "@/lib/format";
import { addDays, zonedDate } from "@/lib/zoned-time";

describe("zonedDate", () => {
  it("returns the salon's calendar day, not the UTC day", () => {
    // 23:30 UTC on 6 Dec is already 01:30 on 7 Dec in Kyiv (UTC+2).
    expect(zonedDate(new Date("2026-12-06T23:30:00Z"), "Europe/Kyiv")).toBe("2026-12-07");
    expect(zonedDate(new Date("2026-12-06T21:30:00Z"), "Europe/Kyiv")).toBe("2026-12-06");
  });
});

describe("addDays", () => {
  it("crosses month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });
});

describe("formatting", () => {
  it("formats prices from cents", () => {
    expect(formatPrice(4500)).toBe("€45.00");
    expect(formatPrice(1850)).toBe("€18.50");
  });

  it("formats durations", () => {
    expect(formatDuration(30)).toBe("30 min");
    expect(formatDuration(60)).toBe("1 h");
    expect(formatDuration(90)).toBe("1 h 30 min");
  });

  it("shows times in the salon's time zone", () => {
    expect(formatTime("2026-12-07T07:00:00Z", "Europe/Kyiv")).toBe("09:00");
  });

  it("formats calendar dates without shifting the day", () => {
    expect(formatDate("2026-12-07")).toBe("Mon, 7 Dec 2026");
    expect(formatDate("2026-12-07", { year: false })).toBe("Mon 7 Dec");
  });
});

describe("formatCalendarChip", () => {
  it("splits a date into weekday and day", () => {
    expect(formatCalendarChip("2026-12-07")).toEqual({ weekday: "Mon", day: "7 Dec" });
  });
});

describe("admin date helpers", () => {
  it("finds the Monday of a week", async () => {
    const { weekStart } = await import("@/lib/admin-dates");
    expect(weekStart("2026-12-07")).toBe("2026-12-07"); // Monday
    expect(weekStart("2026-12-13")).toBe("2026-12-07"); // Sunday
    expect(weekStart("2027-01-01")).toBe("2026-12-28"); // across the year
  });

  it("turns salon days into a UTC range", async () => {
    const { dayRangeUtc } = await import("@/lib/admin-dates");
    expect(dayRangeUtc("2026-12-07", "2026-12-13", "Europe/Kyiv")).toEqual({
      start: "2026-12-06T22:00:00.000Z",
      end: "2026-12-13T22:00:00.000Z",
    });
  });
});
