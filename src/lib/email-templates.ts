import type { Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { zonedDate } from "@/lib/zoned-time";

export type BookingEmailData = {
  /** Language of the email: the one the booking was made in. */
  locale: Locale;
  customerName: string;
  serviceName: string;
  staffName: string;
  startsAt: string;
  endsAt: string;
  priceCents: number;
  timeZone: string;
  /** The site in the email's language, e.g. "https://…/uk". */
  siteUrl: string;
  /** One-time link to move or cancel the booking (confirmation, reminder and "moved" emails). */
  manageUrl?: string;
};

export type EmailContent = { subject: string; html: string; text: string };

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const day = (d: BookingEmailData, instant: string) =>
  formatDate(zonedDate(new Date(instant), d.timeZone), { locale: d.locale });
const at = (d: BookingEmailData, instant: string) => formatTime(instant, d.timeZone, d.locale);

function details(d: BookingEmailData, t: Dictionary) {
  const time = `${at(d, d.startsAt)}–${at(d, d.endsAt)}`;
  return [
    [t.details.service, d.serviceName],
    [t.details.specialist, d.staffName],
    [t.details.date, day(d, d.startsAt)],
    [t.details.time, `${time} (${d.timeZone})`],
    [t.details.price, formatPrice(d.priceCents, d.locale)],
  ] as const;
}

function layout(title: string, intro: string, d: BookingEmailData, extraHtml = "") {
  const t = getDictionary(d.locale);
  const rows = details(d, t)
    .map(
      ([label, value]) =>
        `<tr><td style="padding:4px 16px 4px 0;color:#666">${label}</td><td style="padding:4px 0">${escapeHtml(value)}</td></tr>`,
    )
    .join("");
  return `<!doctype html>
<html lang="${d.locale}"><body style="margin:0;padding:24px;font-family:system-ui,sans-serif;color:#111;line-height:1.5">
<div style="max-width:520px;margin:0 auto">
<p style="font-weight:600">Aurora Studio</p>
<h1 style="font-size:22px">${escapeHtml(title)}</h1>
<p>${escapeHtml(intro)}</p>
<table style="border-collapse:collapse;margin:16px 0">${rows}</table>
${extraHtml}
<p style="color:#666;font-size:13px;margin-top:32px">${escapeHtml(t.email.demoNote)}</p>
</div></body></html>`;
}

function text(d: BookingEmailData, intro: string, extra = "") {
  const t = getDictionary(d.locale);
  const rows = details(d, t)
    .map(([label, value]) => `${label}: ${value}`)
    .join("\n");
  return `${intro}\n\n${rows}${extra}\n\n${t.email.demoNote}`;
}

function manageHtml(d: BookingEmailData, note = "") {
  if (!d.manageUrl) return "";
  const t = getDictionary(d.locale).email;
  return `<p>${escapeHtml(t.plansChanged)} <a href="${escapeHtml(d.manageUrl)}">${escapeHtml(t.manageLink)}</a>. ${escapeHtml(t.manageHint)} ${escapeHtml(note)}</p>`;
}

function manageText(d: BookingEmailData, note = "") {
  if (!d.manageUrl) return "";
  const t = getDictionary(d.locale).email;
  return `\n\n${t.plansChanged} ${t.manageLink}: ${d.manageUrl}\n${t.manageHint}${note ? ` ${note}` : ""}`;
}

export function bookingConfirmationEmail(d: BookingEmailData): EmailContent {
  const t = getDictionary(d.locale).email;
  const intro = t.confirmed.intro(d.customerName);
  return {
    subject: t.confirmed.subject(d.serviceName, day(d, d.startsAt)),
    html: layout(t.confirmed.title, intro, d, manageHtml(d)),
    text: text(d, intro, manageText(d)),
  };
}

/** Sent the day before the appointment. Its link replaces the one from earlier emails. */
export function bookingReminderEmail(d: BookingEmailData): EmailContent {
  const t = getDictionary(d.locale).email;
  const intro = t.reminder.intro(d.customerName);
  return {
    subject: t.reminder.subject(d.serviceName, at(d, d.startsAt)),
    html: layout(t.reminder.title, intro, d, manageHtml(d, t.replacesLink)),
    text: text(d, intro, manageText(d, t.replacesLink)),
  };
}

/** Sent after the customer moved the booking. Its link replaces the one from earlier emails. */
export function bookingRescheduledEmail(
  d: BookingEmailData,
  previousStartsAt: string,
): EmailContent {
  const t = getDictionary(d.locale).email;
  const was = `${day(d, previousStartsAt)}, ${at(d, previousStartsAt)}`;
  const intro = t.moved.intro(d.customerName, was);
  return {
    subject: t.moved.subject(d.serviceName, day(d, d.startsAt), at(d, d.startsAt)),
    html: layout(t.moved.title, intro, d, manageHtml(d, t.replacesLink)),
    text: text(d, intro, manageText(d, t.replacesLink)),
  };
}

export function bookingCancelledEmail(d: BookingEmailData): EmailContent {
  const t = getDictionary(d.locale).email;
  const intro = t.cancelled.intro(d.customerName);
  const againHtml = `<p><a href="${escapeHtml(d.siteUrl)}/book">${escapeHtml(t.cancelled.bookAgain)}</a></p>`;
  return {
    subject: t.cancelled.subject(d.serviceName),
    html: layout(t.cancelled.title, intro, d, againHtml),
    text: text(d, intro, `\n\n${t.cancelled.bookAgain}: ${d.siteUrl}/book`),
  };
}
