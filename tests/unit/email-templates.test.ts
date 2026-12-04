import { describe, expect, it } from "vitest";

import {
  bookingCancelledEmail,
  bookingConfirmationEmail,
  bookingReminderEmail,
  bookingRescheduledEmail,
} from "@/lib/email-templates";

const data = {
  locale: "en" as const,
  customerName: "Anna",
  serviceName: "Women's haircut",
  staffName: "Olivia Hart",
  startsAt: "2026-12-07T07:00:00Z",
  endsAt: "2026-12-07T08:00:00Z",
  priceCents: 4500,
  timeZone: "Europe/Kyiv",
  siteUrl: "https://aurora.example",
  manageUrl: "https://aurora.example/manage/abc",
};

describe("bookingConfirmationEmail", () => {
  it("shows the appointment in the salon's time zone, with the manage link", () => {
    const email = bookingConfirmationEmail(data);
    expect(email.subject).toBe("Booking confirmed: Women's haircut, Mon, 7 Dec 2026");
    expect(email.text).toContain("Time: 09:00–10:00 (Europe/Kyiv)");
    expect(email.text).toContain("Price: €45.00");
    expect(email.text).toContain("https://aurora.example/manage/abc");
    expect(email.html).toContain('href="https://aurora.example/manage/abc"');
    expect(email.text).toContain("portfolio demo");
  });

  it("escapes customer input in the HTML version", () => {
    const email = bookingConfirmationEmail({ ...data, customerName: '<img src=x onerror="x">' });
    expect(email.html).not.toContain("<img");
    expect(email.html).toContain("&lt;img src=x onerror=&quot;x&quot;&gt;");
  });
});

describe("bookingReminderEmail", () => {
  it("names the local time and carries the new manage link", () => {
    const email = bookingReminderEmail(data);
    expect(email.subject).toBe("Reminder: Women's haircut tomorrow at 09:00");
    expect(email.text).toContain("Date: Mon, 7 Dec 2026");
    expect(email.text).toContain("https://aurora.example/manage/abc");
    expect(email.text).toContain("replaces the one in your earlier email");
  });
});

describe("bookingRescheduledEmail", () => {
  it("shows the old and the new time, and a fresh link", () => {
    const email = bookingRescheduledEmail(
      { ...data, startsAt: "2026-12-08T12:30:00Z", endsAt: "2026-12-08T13:30:00Z" },
      "2026-12-07T07:00:00Z",
    );
    expect(email.subject).toBe("Booking moved: Women's haircut, Tue, 8 Dec 2026 at 14:30");
    expect(email.text).toContain("It was on Mon, 7 Dec 2026, 09:00");
    expect(email.text).toContain("Time: 14:30–15:30 (Europe/Kyiv)");
    expect(email.text).toContain("https://aurora.example/manage/abc");
  });
});

describe("bookingCancelledEmail", () => {
  it("has no cancel link and offers to book again", () => {
    const email = bookingCancelledEmail({ ...data, manageUrl: undefined });
    expect(email.subject).toBe("Booking cancelled: Women's haircut");
    expect(email.text).not.toContain("/manage/");
    expect(email.text).toContain("https://aurora.example/book");
  });
});

describe("emails in Ukrainian", () => {
  const uk = { ...data, locale: "uk" as const, serviceName: "Жіноча стрижка" };

  it("writes the whole email in the booking's language", () => {
    const email = bookingConfirmationEmail(uk);
    expect(email.subject).toBe("Запис підтверджено: Жіноча стрижка, пн, 7 груд. 2026 р.");
    expect(email.text).toContain("Час: 09:00–10:00 (Europe/Kyiv)");
    expect(email.text).toContain("Ціна: 45,00\u00a0€");
    expect(email.text).toContain("Перенести або скасувати: https://aurora.example/manage/abc");
    expect(email.html).toContain('<html lang="uk">');
  });

  it("uses Ukrainian for the reminder subject", () => {
    expect(bookingReminderEmail(uk).subject).toBe("Нагадування: Жіноча стрижка завтра о 09:00");
  });
});
