import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { zonedDate } from "@/lib/zoned-time";

export type BookingEmailData = {
  customerName: string;
  serviceName: string;
  staffName: string;
  startsAt: string;
  endsAt: string;
  priceCents: number;
  timeZone: string;
  siteUrl: string;
  /** Present in the confirmation email only. */
  cancelUrl?: string;
};

export type EmailContent = { subject: string; html: string; text: string };

const DEMO_NOTE =
  "Aurora Studio is a fictional salon in a portfolio demo — no real appointment has been made.";

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function details(d: BookingEmailData) {
  const date = formatDate(zonedDate(new Date(d.startsAt), d.timeZone));
  const time = `${formatTime(d.startsAt, d.timeZone)}–${formatTime(d.endsAt, d.timeZone)}`;
  return [
    ["Service", d.serviceName],
    ["Specialist", d.staffName],
    ["Date", date],
    ["Time", `${time} (${d.timeZone})`],
    ["Price", formatPrice(d.priceCents)],
  ] as const;
}

function layout(title: string, intro: string, d: BookingEmailData, extraHtml = "") {
  const rows = details(d)
    .map(
      ([label, value]) =>
        `<tr><td style="padding:4px 16px 4px 0;color:#666">${label}</td><td style="padding:4px 0">${escapeHtml(value)}</td></tr>`,
    )
    .join("");
  return `<!doctype html>
<html lang="en"><body style="margin:0;padding:24px;font-family:system-ui,sans-serif;color:#111;line-height:1.5">
<div style="max-width:520px;margin:0 auto">
<p style="font-weight:600">Aurora Studio</p>
<h1 style="font-size:22px">${escapeHtml(title)}</h1>
<p>${escapeHtml(intro)}</p>
<table style="border-collapse:collapse;margin:16px 0">${rows}</table>
${extraHtml}
<p style="color:#666;font-size:13px;margin-top:32px">${DEMO_NOTE}</p>
</div></body></html>`;
}

function textDetails(d: BookingEmailData) {
  return details(d)
    .map(([label, value]) => `${label}: ${value}`)
    .join("\n");
}

export function bookingConfirmationEmail(d: BookingEmailData): EmailContent {
  const intro = `Hi ${d.customerName}, your appointment is booked.`;
  const cancelHtml = d.cancelUrl
    ? `<p>Can't make it? <a href="${escapeHtml(d.cancelUrl)}">Cancel your booking</a>. The link works until the appointment starts.</p>`
    : "";
  const cancelText = d.cancelUrl
    ? `\n\nCan't make it? Cancel your booking: ${d.cancelUrl}\nThe link works until the appointment starts.`
    : "";

  return {
    subject: `Booking confirmed: ${d.serviceName}, ${formatDate(zonedDate(new Date(d.startsAt), d.timeZone))}`,
    html: layout("Booking confirmed", intro, d, cancelHtml),
    text: `${intro}\n\n${textDetails(d)}${cancelText}\n\n${DEMO_NOTE}`,
  };
}

/** Sent the day before the appointment. Its cancel link replaces the one from the confirmation. */
export function bookingReminderEmail(d: BookingEmailData): EmailContent {
  const intro = `Hi ${d.customerName}, this is a reminder of your appointment tomorrow.`;
  const cancelHtml = d.cancelUrl
    ? `<p>Can't make it? <a href="${escapeHtml(d.cancelUrl)}">Cancel your booking</a> so someone else can take the time. This link replaces the one in your confirmation email.</p>`
    : "";
  const cancelText = d.cancelUrl
    ? `\n\nCan't make it? Cancel your booking so someone else can take the time: ${d.cancelUrl}\nThis link replaces the one in your confirmation email.`
    : "";

  return {
    subject: `Reminder: ${d.serviceName} tomorrow at ${formatTime(d.startsAt, d.timeZone)}`,
    html: layout("See you tomorrow", intro, d, cancelHtml),
    text: `${intro}\n\n${textDetails(d)}${cancelText}\n\n${DEMO_NOTE}`,
  };
}

export function bookingCancelledEmail(d: BookingEmailData): EmailContent {
  const intro = `Hi ${d.customerName}, your appointment has been cancelled.`;
  const againHtml = `<p><a href="${escapeHtml(d.siteUrl)}/book">Book another time</a></p>`;
  return {
    subject: `Booking cancelled: ${d.serviceName}`,
    html: layout("Booking cancelled", intro, d, againHtml),
    text: `${intro}\n\n${textDetails(d)}\n\nBook another time: ${d.siteUrl}/book\n\n${DEMO_NOTE}`,
  };
}
