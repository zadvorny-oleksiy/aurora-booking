import { describe, expect, it } from "vitest";

import { serviceSchema, workingHoursSchema } from "@/lib/validation/admin";

describe("serviceSchema", () => {
  const base = {
    name: "Cut",
    nameUk: "",
    description: "",
    descriptionUk: "",
    durationMin: "45",
    isActive: true,
  };

  it("converts a price in euros to cents", () => {
    expect(serviceSchema.parse({ ...base, price: "45" }).price).toBe(4500);
    expect(serviceSchema.parse({ ...base, price: "18,50" }).price).toBe(1850);
    expect(serviceSchema.parse({ ...base, price: "0.1" }).price).toBe(10);
  });

  it("stores an empty Ukrainian translation as null (the English text is shown)", () => {
    const parsed = serviceSchema.parse({ ...base, price: "45", nameUk: "  ", descriptionUk: "" });
    expect(parsed.nameUk).toBeNull();
    expect(parsed.descriptionUk).toBeNull();
    expect(serviceSchema.parse({ ...base, price: "45", nameUk: "Стрижка" }).nameUk).toBe("Стрижка");
  });

  it("rejects bad prices and durations", () => {
    expect(serviceSchema.safeParse({ ...base, price: "-5" }).success).toBe(false);
    expect(serviceSchema.safeParse({ ...base, price: "4.555" }).success).toBe(false);
    expect(serviceSchema.safeParse({ ...base, price: "45", durationMin: "2" }).success).toBe(false);
  });
});

describe("workingHoursSchema", () => {
  it("accepts a day with a break", () => {
    const rows = [
      { weekday: 1, start: "09:00", end: "13:00" },
      { weekday: 1, start: "14:00", end: "18:00" },
    ];
    expect(workingHoursSchema.safeParse(rows).success).toBe(true);
  });

  it("rejects overlapping intervals and end before start", () => {
    expect(
      workingHoursSchema.safeParse([
        { weekday: 1, start: "09:00", end: "13:00" },
        { weekday: 1, start: "12:00", end: "18:00" },
      ]).success,
    ).toBe(false);
    expect(
      workingHoursSchema.safeParse([{ weekday: 2, start: "18:00", end: "09:00" }]).success,
    ).toBe(false);
  });
});
