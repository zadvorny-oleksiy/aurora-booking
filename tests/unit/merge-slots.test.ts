import { describe, expect, it } from "vitest";

import { mergeStaffSlots } from "@/lib/slots";

const slot = (start: string, end: string) => ({ start: new Date(start), end: new Date(end) });

describe("mergeStaffSlots", () => {
  it("lists each start time once, with every staff member free at that time", () => {
    const merged = mergeStaffSlots({
      olivia: [slot("2026-12-07T07:00:00Z", "2026-12-07T08:00:00Z")],
      sofia: [
        slot("2026-12-07T07:00:00Z", "2026-12-07T08:00:00Z"),
        slot("2026-12-07T06:30:00Z", "2026-12-07T07:30:00Z"),
      ],
    });

    expect(merged).toEqual([
      { start: "2026-12-07T06:30:00.000Z", end: "2026-12-07T07:30:00.000Z", staffIds: ["sofia"] },
      {
        start: "2026-12-07T07:00:00.000Z",
        end: "2026-12-07T08:00:00.000Z",
        staffIds: ["olivia", "sofia"],
      },
    ]);
  });

  it("returns an empty list when nobody is free", () => {
    expect(mergeStaffSlots({ olivia: [], sofia: [] })).toEqual([]);
  });
});
