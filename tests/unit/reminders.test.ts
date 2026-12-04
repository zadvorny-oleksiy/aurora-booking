import { describe, expect, it } from "vitest";

import { reminderWindow } from "@/lib/reminders";

const KYIV = "Europe/Kyiv";

describe("reminderWindow", () => {
  it("covers tomorrow in the salon's time zone", () => {
    // 17:00 in Kyiv (UTC+2) on Friday 4 Dec → Saturday 5 Dec, 00:00–24:00 Kyiv time.
    expect(reminderWindow(new Date("2026-12-04T15:00:00Z"), KYIV)).toEqual({
      date: "2026-12-05",
      start: "2026-12-04T22:00:00.000Z",
      end: "2026-12-05T22:00:00.000Z",
    });
  });

  it("uses the salon's date, not the UTC date, late in the evening", () => {
    // 23:30 UTC is already 01:30 the next day in Kyiv, so "tomorrow" is the 6th.
    expect(reminderWindow(new Date("2026-12-04T23:30:00Z"), KYIV).date).toBe("2026-12-06");
  });

  it("is 23 hours long when the clocks go forward that night", () => {
    // Kyiv switches to summer time on Sunday 28 March 2027.
    const w = reminderWindow(new Date("2027-03-27T15:00:00Z"), KYIV);
    expect(w.date).toBe("2027-03-28");
    expect(Date.parse(w.end) - Date.parse(w.start)).toBe(23 * 3_600_000);
  });

  it("is 25 hours long when the clocks go back that night", () => {
    // Kyiv switches back to winter time on Sunday 31 October 2027.
    const w = reminderWindow(new Date("2027-10-30T15:00:00Z"), KYIV);
    expect(w.date).toBe("2027-10-31");
    expect(Date.parse(w.end) - Date.parse(w.start)).toBe(25 * 3_600_000);
  });
});
