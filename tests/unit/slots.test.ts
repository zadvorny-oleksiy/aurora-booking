import { describe, expect, it } from "vitest";

import { getAvailableSlots, type SlotQuery } from "@/lib/slots";

const KYIV = "Europe/Kyiv";

/** Monday 7 December 2026. Kyiv is on winter time (UTC+2). */
const MONDAY = "2026-12-07";

function query(overrides: Partial<SlotQuery> = {}): SlotQuery {
  return {
    date: MONDAY,
    timeZone: KYIV,
    durationMin: 60,
    stepMin: 30,
    workingHours: [{ weekday: 1, startTime: "09:00", endTime: "11:00" }],
    busy: [],
    now: new Date("2026-12-01T00:00:00Z"),
    ...overrides,
  };
}

/** Slot start times as ISO strings in UTC, for readable assertions. */
function starts(q: SlotQuery) {
  return getAvailableSlots(q).map((slot) => slot.start.toISOString());
}

describe("getAvailableSlots", () => {
  it("offers every step that fits inside the working hours", () => {
    expect(starts(query())).toEqual([
      "2026-12-07T07:00:00.000Z", // 09:00 Kyiv
      "2026-12-07T07:30:00.000Z", // 09:30
      "2026-12-07T08:00:00.000Z", // 10:00 — ends exactly at 11:00
    ]);
  });

  it("does not offer a slot that would run past closing time", () => {
    expect(starts(query({ durationMin: 90 }))).toEqual([
      "2026-12-07T07:00:00.000Z", // 09:00–10:30
      "2026-12-07T07:30:00.000Z", // 09:30–11:00
    ]);
  });

  it("does not offer a slot that would run into a break", () => {
    const workingHours = [
      { weekday: 1, startTime: "09:00:00", endTime: "11:00:00" },
      { weekday: 1, startTime: "12:00:00", endTime: "14:00:00" }, // lunch 11:00–12:00
    ];
    expect(starts(query({ workingHours }))).toEqual([
      "2026-12-07T07:00:00.000Z", // 09:00
      "2026-12-07T07:30:00.000Z", // 09:30
      "2026-12-07T08:00:00.000Z", // 10:00 (10:30 would end in the break)
      "2026-12-07T10:00:00.000Z", // 12:00
      "2026-12-07T10:30:00.000Z", // 12:30
      "2026-12-07T11:00:00.000Z", // 13:00
    ]);
  });

  it("offers nothing on a day without working hours", () => {
    expect(starts(query({ date: "2026-12-06" }))).toEqual([]); // Sunday
  });

  it("uses only the working hours of the requested weekday", () => {
    const workingHours = [
      { weekday: 1, startTime: "09:00", endTime: "10:00" }, // Monday
      { weekday: 2, startTime: "15:00", endTime: "16:00" }, // Tuesday
    ];
    expect(starts(query({ date: "2026-12-08", workingHours }))).toEqual([
      "2026-12-08T13:00:00.000Z", // Tuesday 15:00
    ]);
  });

  it("skips slots that overlap a booking, but allows back-to-back appointments", () => {
    const workingHours = [{ weekday: 1, startTime: "09:00", endTime: "12:00" }];
    const busy = [
      { start: new Date("2026-12-07T07:30:00Z"), end: new Date("2026-12-07T08:30:00Z") }, // 09:30–10:30
    ];
    expect(starts(query({ workingHours, busy }))).toEqual([
      "2026-12-07T08:30:00.000Z", // 10:30, starts right when the booking ends
      "2026-12-07T09:00:00.000Z", // 11:00
    ]);
  });

  it("offers nothing during time off that covers the whole day", () => {
    const busy = [
      { start: new Date("2026-12-06T22:00:00Z"), end: new Date("2026-12-07T22:00:00Z") },
    ];
    expect(starts(query({ busy }))).toEqual([]);
  });

  it("does not offer times that have already passed", () => {
    const now = new Date("2026-12-07T07:40:00Z"); // 09:40 Kyiv
    expect(starts(query({ now }))).toEqual(["2026-12-07T08:00:00.000Z"]); // 10:00
  });

  it("respects the minimum notice before an appointment", () => {
    const workingHours = [{ weekday: 1, startTime: "09:00", endTime: "12:00" }];
    const now = new Date("2026-12-07T07:40:00Z"); // 09:40 Kyiv; earliest allowed start 10:40
    expect(starts(query({ workingHours, now, minNoticeMin: 60 }))).toEqual([
      "2026-12-07T09:00:00.000Z", // 11:00
    ]);
  });

  it("keeps the step grid even when it does not divide the working hours evenly", () => {
    const workingHours = [{ weekday: 1, startTime: "09:00", endTime: "10:45" }];
    expect(starts(query({ workingHours, durationMin: 30, stepMin: 45 }))).toEqual([
      "2026-12-07T07:00:00.000Z", // 09:00
      "2026-12-07T07:45:00.000Z", // 09:45 (10:30 would end at 11:00)
    ]);
  });

  it("returns slot end times that match the service duration", () => {
    const [first] = getAvailableSlots(query({ durationMin: 45 }));
    expect(first.end.toISOString()).toBe("2026-12-07T07:45:00.000Z");
  });

  it("rejects invalid input", () => {
    expect(() => getAvailableSlots(query({ durationMin: 0 }))).toThrow();
    expect(() => getAvailableSlots(query({ stepMin: -15 }))).toThrow();
    expect(() => getAvailableSlots(query({ date: "2026-02-30" }))).toThrow();
  });
});

// Daylight-saving mechanics are tested with Europe/Berlin: its rules are long settled, so these
// tests do not depend on future political decisions about Ukrainian summer time.
describe("getAvailableSlots across daylight-saving changes", () => {
  const BERLIN = "Europe/Berlin";

  it("uses the summer offset on the day clocks go forward", () => {
    // 28 March 2027: Berlin switches from UTC+1 to UTC+2 at 02:00 local.
    const q = query({
      date: "2027-03-28",
      timeZone: BERLIN,
      workingHours: [{ weekday: 7, startTime: "09:00", endTime: "10:00" }],
    });
    expect(starts(q)).toEqual(["2027-03-28T07:00:00.000Z"]); // 09:00 at UTC+2
  });

  it("skips local times that do not exist when clocks go forward", () => {
    // 02:00–03:00 local does not exist on 28 March 2027 in Berlin.
    const q = query({
      date: "2027-03-28",
      timeZone: BERLIN,
      durationMin: 30,
      workingHours: [{ weekday: 7, startTime: "01:00", endTime: "04:00" }],
    });
    expect(starts(q)).toEqual([
      "2027-03-28T00:00:00.000Z", // 01:00 at UTC+1
      "2027-03-28T00:30:00.000Z", // 01:30 at UTC+1, ends at 03:00 local
      // 02:00 and 02:30 do not exist — no slots, and no duplicates of 03:00 / 03:30
      "2027-03-28T01:00:00.000Z", // 03:00 at UTC+2
      "2027-03-28T01:30:00.000Z", // 03:30 at UTC+2, ends at 04:00 closing (02:00 UTC)
    ]);
  });

  it("offers a repeated local time only once when clocks go back", () => {
    // 31 October 2027: Berlin switches from UTC+2 to UTC+1 at 03:00 local; 02:00–03:00 happens twice.
    const q = query({
      date: "2027-10-31",
      timeZone: BERLIN,
      stepMin: 60,
      workingHours: [{ weekday: 7, startTime: "01:00", endTime: "04:00" }],
    });
    expect(starts(q)).toEqual([
      "2027-10-30T23:00:00.000Z", // 01:00 at UTC+2
      "2027-10-31T00:00:00.000Z", // 02:00, first occurrence (UTC+2)
      "2027-10-31T02:00:00.000Z", // 03:00 at UTC+1, ends at 04:00 closing
    ]);
  });

  it("uses the winter offset after clocks go back", () => {
    const q = query({
      date: "2027-11-01", // Monday
      timeZone: BERLIN,
      workingHours: [{ weekday: 1, startTime: "09:00", endTime: "10:00" }],
    });
    expect(starts(q)).toEqual(["2027-11-01T08:00:00.000Z"]); // 09:00 at UTC+1
  });
});
