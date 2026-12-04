import { describe, expect, it } from "vitest";

import {
  bookingCancelledEmail,
  bookingConfirmationEmail,
  bookingReminderEmail,
} from "@/lib/email-templates";

const data = {
  customerName: "Anna",
  serviceName: "Women's haircut",
  staffName: "Olivia Hart",
  startsAt: "2026-12-07T07:00:00Z",
  endsAt: "2026-12-07T08:00:00Z",
  priceCents: 4500,
  timeZone: "Europe/Kyiv",
  siteUrl: "https://aurora.example",
  cancelUrl: "https://aurora.example/cancel/abc",
};

describe("bookingConfirmationEmail", () => {
  it("shows the appointment in the salon's time zone, with the cancel link", () => {
    const email = bookingConfirmationEmail(data);
    expect(email.subject).toBe("Booking confirmed: Women's haircut, Mon, 7 Dec 2026");
    expect(email.text).toContain("Time: 09:00–10:00 (Europe/Kyiv)");
    expect(email.text).toContain("Price: €45.00");
    expect(email.text).toContain("https://aurora.example/cancel/abc");
    expect(email.html).toContain('href="https://aurora.example/cancel/abc"');
    expect(email.text).toContain("portfolio demo");
  });

  it("escapes customer input in the HTML version", () => {
    const email = bookingConfirmationEmail({ ...data, customerName: '<img src=x onerror="x">' });
    expect(email.html).not.toContain("<img");
    expect(email.html).toContain("&lt;img src=x onerror=&quot;x&quot;&gt;");
  });
});

describe("bookingReminderEmail", () => {
  it("names the local time and carries the new cancel link", () => {
    const email = bookingReminderEmail(data);
    expect(email.subject).toBe("Reminder: Women's haircut tomorrow at 09:00");
    expect(email.text).toContain("Date: Mon, 7 Dec 2026");
    expect(email.text).toContain("https://aurora.example/cancel/abc");
    expect(email.text).toContain("replaces the one in your confirmation email");
  });
});

describe("bookingCancelledEmail", () => {
  it("has no cancel link and offers to book again", () => {
    const email = bookingCancelledEmail({ ...data, cancelUrl: undefined });
    expect(email.subject).toBe("Booking cancelled: Women's haircut");
    expect(email.text).not.toContain("/cancel/");
    expect(email.text).toContain("https://aurora.example/book");
  });
});
