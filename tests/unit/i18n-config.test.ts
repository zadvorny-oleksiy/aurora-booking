import { describe, expect, it } from "vitest";

import { localeOfPath, localePath, negotiateLocale, switchLocale } from "@/i18n/config";

describe("negotiateLocale", () => {
  it("prefers the remembered choice", () => {
    expect(negotiateLocale("uk", "en-US,en;q=0.9")).toBe("uk");
  });

  it.each([
    ["uk-UA,uk;q=0.9,en-US;q=0.8", "uk"],
    ["en-US,en;q=0.9,uk;q=0.8", "en"],
    ["de-DE,de;q=0.9,uk;q=0.5", "uk"],
    ["de-DE,fr;q=0.9", "en"],
    ["en;q=0.2,uk;q=0.8", "uk"],
    ["uk;q=0", "en"],
  ])("Accept-Language %s → %s", (header, locale) => {
    expect(negotiateLocale(undefined, header)).toBe(locale);
  });

  it("falls back to English", () => {
    expect(negotiateLocale("xx", null)).toBe("en");
  });
});

describe("paths", () => {
  it("prefixes once", () => {
    expect(localePath("uk", "/book?x=1")).toBe("/uk/book?x=1");
    expect(localePath("uk", "/")).toBe("/uk");
    expect(localePath("uk", "/en/book")).toBe("/en/book");
    expect(localePath("uk", "https://t.me/bot")).toBe("https://t.me/bot");
  });

  it("knows the language of a path", () => {
    expect(localeOfPath("/uk/admin")).toBe("uk");
    expect(localeOfPath("/en")).toBe("en");
    expect(localeOfPath("/english")).toBeNull();
  });

  it("switches the language of the same page", () => {
    expect(switchLocale("/en/book", "uk")).toBe("/uk/book");
    expect(switchLocale("/en", "uk")).toBe("/uk");
  });
});

describe("formats in Ukrainian", () => {
  it("dates, prices and durations", async () => {
    const { formatDate, formatDuration, formatPrice, formatTime } = await import("@/lib/format");
    expect(formatDate("2026-12-07", { locale: "uk" })).toBe("пн, 7 груд. 2026 р.");
    expect(formatPrice(4500, "uk")).toBe("45,00\u00a0€"); // non-breaking space
    expect(formatPrice(4500, "en")).toBe("€45.00");
    expect(formatDuration(90, "uk")).toBe("1 год 30 хв");
    expect(formatTime("2026-12-07T07:05:00Z", "Europe/Kyiv", "uk")).toBe("09:05");
  });
});
