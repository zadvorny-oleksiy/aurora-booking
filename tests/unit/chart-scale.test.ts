import { describe, expect, it } from "vitest";

import { heatStep, niceTicks } from "@/lib/chart-scale";

describe("niceTicks", () => {
  it.each([
    [2340, [0, 1000, 2000, 3000]],
    [100, [0, 25, 50, 75, 100]],
    [7, [0, 2, 4, 6, 8]],
    [0.9, [0, 0.25, 0.5, 0.75, 1]],
  ])("max %d → %o", (max, ticks) => {
    expect(niceTicks(max)).toEqual(ticks);
  });

  it("gives a usable axis for an empty chart", () => {
    expect(niceTicks(0)).toEqual([0, 1]);
  });
});

describe("heatStep", () => {
  it("maps counts to five steps, zero to none", () => {
    expect([0, 1, 2, 5, 9, 10].map((c) => heatStep(c, 10))).toEqual([0, 1, 1, 3, 5, 5]);
    expect(heatStep(3, 0)).toBe(0);
  });
});
