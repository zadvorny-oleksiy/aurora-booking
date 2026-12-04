import { describe, expect, it } from "vitest";

import { decodeCallback, encodeCallback, type Callback } from "@/lib/telegram/callback";
import { bookingNotice, isButtonUrl } from "@/lib/telegram/messages";
import { escapeTelegramHtml, nameFromProfile, parseSession } from "@/lib/telegram/session";

const ID = "00000000-0000-4000-8000-000000000101";

describe("Telegram callback data", () => {
  it.each<Callback>([
    { kind: "service", serviceId: ID },
    { kind: "staff", staffId: "any" },
    { kind: "staff", staffId: ID },
    { kind: "week", offset: 2 },
    { kind: "date", date: "2026-12-07" },
    { kind: "time", startsAt: "2026-12-07T07:15:00.000Z" },
    { kind: "back", to: "date" },
    { kind: "confirm" },
    { kind: "restart" },
    { kind: "manage", bookingId: ID },
  ])("round-trips %o within Telegram's 64-byte limit", (callback) => {
    const data = encodeCallback(callback);
    expect(new TextEncoder().encode(data).length).toBeLessThanOrEqual(64);
    expect(decodeCallback(data)).toEqual(callback);
  });

  it("encodes a time in a few characters", () => {
    expect(encodeCallback({ kind: "time", startsAt: "2026-12-07T07:15:00Z" })).toMatch(
      /^t:[0-9a-z]{5,6}$/,
    );
  });

  it.each([
    undefined,
    "",
    "s:not-a-uuid",
    "p:everyone",
    "d:2026-02-30",
    "w:99",
    "w:-1",
    "t:ZZ",
    "b:payment",
    "m:1; drop table bookings",
    "q:anything",
    "s" + "x".repeat(70),
  ])("rejects %s", (data) => {
    expect(decodeCallback(data)).toBeNull();
  });
});

describe("Telegram session state", () => {
  it("accepts a booking in progress", () => {
    expect(parseSession({ step: "staff", serviceId: ID })).toEqual({
      step: "staff",
      serviceId: ID,
    });
  });

  it("starts over on anything malformed", () => {
    expect(parseSession({ step: "pay" })).toBeNull();
    expect(parseSession({ step: "time", serviceId: "x" })).toBeNull();
    expect(parseSession(null)).toBeNull();
  });
});

describe("helpers", () => {
  it("builds a name from the Telegram profile", () => {
    expect(nameFromProfile({ first_name: "Anna", last_name: "Koval" })).toBe("Anna Koval");
    expect(nameFromProfile({ first_name: " " })).toBe("Telegram user");
    expect(nameFromProfile({ first_name: "x".repeat(300) })).toHaveLength(100);
  });

  it("escapes text for Telegram HTML", () => {
    expect(escapeTelegramHtml("<b>Tom & Jerry</b>")).toBe("&lt;b&gt;Tom &amp; Jerry&lt;/b&gt;");
  });
});

describe("booking messages", () => {
  const d = {
    serviceName: "Brow <shaping>",
    staffName: "Sofia Kim",
    startsAt: "2026-12-07T07:00:00Z",
    endsAt: "2026-12-07T07:30:00Z",
    priceCents: 1800,
    timeZone: "Europe/Kyiv",
  };

  it("shows the salon's local time and escapes names", () => {
    const text = bookingNotice("confirmed", d, "en");
    expect(text).toContain("Mon, 7 Dec 2026, 09:00–09:30");
    expect(text).toContain("Brow &lt;shaping&gt;");
    expect(text).toContain("€18.00");
  });

  it("speaks Ukrainian when the booking is Ukrainian", () => {
    const text = bookingNotice("reminder", d, "uk");
    expect(text).toContain("Чекаємо вас завтра");
    expect(text).toContain("пн, 7 груд. 2026 р., 09:00–09:30");
    expect(text).toContain("18,00\u00a0€");
  });

  it("puts a localhost link into the text, because Telegram rejects it on a button", () => {
    expect(bookingNotice("reminder", d, "en", "http://localhost:3000/manage/abc")).toContain(
      "http://localhost:3000/manage/abc",
    );
    expect(bookingNotice("reminder", d, "en", "https://aurora.example/manage/abc")).not.toContain(
      "/manage/",
    );
    expect(isButtonUrl("https://aurora.example/manage/abc")).toBe(true);
    expect(isButtonUrl("http://aurora.example/x")).toBe(false);
  });
});
