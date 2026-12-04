import { describe, expect, it } from "vitest";

import { apiErrorBody, clientIpFrom, parseBearer, pickLocale } from "@/lib/api/request";

describe("parseBearer", () => {
  it("reads the token from a Bearer header", () => {
    expect(parseBearer("Bearer abc.def-ghi_jkl")).toBe("abc.def-ghi_jkl");
  });

  it("rejects missing, empty and non-Bearer headers", () => {
    expect(parseBearer(null)).toBeNull();
    expect(parseBearer("Bearer ")).toBeNull();
    expect(parseBearer("Basic dXNlcjpwYXNz")).toBeNull();
    expect(parseBearer("Bearer two tokens")).toBeNull();
  });
});

describe("pickLocale", () => {
  it("prefers ?lang over the header", () => {
    expect(pickLocale("uk", "en-GB,en;q=0.9")).toBe("uk");
  });

  it("falls back to Accept-Language, then English", () => {
    expect(pickLocale(null, "uk-UA,uk;q=0.9")).toBe("uk");
    expect(pickLocale("de", null)).toBe("en");
  });
});

describe("clientIpFrom", () => {
  it("takes the first x-forwarded-for address", () => {
    expect(clientIpFrom(new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
  });

  it("falls back to x-real-ip, then 'unknown'", () => {
    expect(clientIpFrom(new Headers({ "x-real-ip": "5.6.7.8" }))).toBe("5.6.7.8");
    expect(clientIpFrom(new Headers())).toBe("unknown");
  });
});

describe("apiErrorBody", () => {
  it("has one shape, with fields only when given", () => {
    expect(apiErrorBody("not_found", "Unknown booking.")).toEqual({
      error: { code: "not_found", message: "Unknown booking." },
    });
    expect(apiErrorBody("validation_failed", "Invalid", { customerName: ["Required"] })).toEqual({
      error: {
        code: "validation_failed",
        message: "Invalid",
        fields: { customerName: ["Required"] },
      },
    });
  });
});
