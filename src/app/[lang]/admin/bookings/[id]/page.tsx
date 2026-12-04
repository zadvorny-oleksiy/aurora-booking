import Link from "@/components/locale-link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { ActionForm } from "@/components/admin/action-form";
import { SelectField } from "@/components/admin/field";
import { StatusBadge } from "@/components/admin/status-badge";
import { isLocale, localized } from "@/i18n/config";
import { titleIn } from "@/i18n/metadata";
import { getT } from "@/i18n/server";
import { getSalonTimeZone } from "@/lib/env";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { paymentLabel, paymentState } from "@/lib/payment-state";
import { zonedDate } from "@/lib/zoned-time";
import { requireAdminArea } from "@/server/admin";

import { updateBookingStatus } from "../actions";

export const generateMetadata = titleIn((t) => t.admin.booking.title);

export default async function AdminBookingPage({
  params,
}: PageProps<"/[lang]/admin/bookings/[id]">) {
  const context = await requireAdminArea();
  const { locale, t } = await getT();
  const tb = t.admin.booking;
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();

  // RLS: admins and the demo admin may read every booking, including contact details.
  const { data: booking, error } = await context.supabase
    .from("bookings")
    .select(
      "id, status, starts_at, ends_at, created_at, cancelled_at, customer_name, customer_email, customer_phone, customer_id, reminder_sent_at, reschedule_count, telegram_chat_id, locale, services(name, name_uk, price_cents), staff(name), payments(status, provider)",
    )
    .eq("id", id.data)
    .maybeSingle();
  if (error) throw error;
  if (!booking) notFound();

  const timeZone = getSalonTimeZone();
  const day = zonedDate(new Date(booking.starts_at), timeZone);
  const at = (instant: string) =>
    `${formatDate(zonedDate(new Date(instant), timeZone), { locale })}, ${formatTime(instant, timeZone, locale)}`;
  const serviceName = localized(locale, booking.services.name, booking.services.name_uk);
  const rows: [string, React.ReactNode][] = [
    [tb.status, <StatusBadge key="s" status={booking.status} />],
    [t.details.service, `${serviceName} · ${formatPrice(booking.services.price_cents, locale)}`],
    [
      tb.payment,
      <span key="pay" className="block first-letter:uppercase">
        {paymentLabel(paymentState(booking.payments), booking.status === "cancelled", t.payment)}
        {booking.payments.length > 0 && ` (${booking.payments[0].provider})`}
      </span>,
    ],
    [t.details.specialist, booking.staff.name],
    [t.details.date, formatDate(day, { locale })],
    [
      t.details.time,
      `${formatTime(booking.starts_at, timeZone, locale)}–${formatTime(booking.ends_at, timeZone, locale)}`,
    ],
    [tb.customer, booking.customer_name],
    [
      tb.email,
      <a key="e" href={`mailto:${booking.customer_email}`} className="underline underline-offset-4">
        {booking.customer_email}
      </a>,
    ],
    [
      tb.phone,
      <a key="p" href={`tel:${booking.customer_phone}`} className="underline underline-offset-4">
        {booking.customer_phone}
      </a>,
    ],
    [tb.account, booking.customer_id ? tb.registered : tb.guest],
    [tb.telegram, booking.telegram_chat_id ? tb.telegramOn : tb.telegramOff],
    [tb.language, t.common.languageNames[isLocale(booking.locale) ? booking.locale : "en"]],
    [tb.booked, at(booking.created_at)],
    [
      tb.reminder,
      booking.reminder_sent_at ? tb.reminderSent(at(booking.reminder_sent_at)) : tb.reminderPending,
    ],
    [
      tb.moved,
      booking.reschedule_count === 0 ? tb.movedNo : tb.movedTimes(booking.reschedule_count),
    ],
  ];

  return (
    <>
      <div className="grid gap-1">
        <Link
          href={`/admin/calendar?view=day&date=${day}`}
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          {tb.back(formatDate(day, { year: false, locale }))}
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">{tb.title}</h1>
      </div>

      <dl className="grid max-w-2xl gap-4 rounded-lg border p-6 sm:grid-cols-[8rem_1fr]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <section className="grid max-w-sm gap-3" aria-labelledby="status-title">
        <h2 id="status-title" className="text-xl font-semibold">
          {tb.changeStatus}
        </h2>
        <ActionForm
          action={updateBookingStatus}
          submitLabel={tb.saveStatus}
          readOnly={!context.canWrite}
        >
          <input type="hidden" name="bookingId" value={booking.id} />
          <SelectField id="status" name="status" label={tb.status} defaultValue={booking.status}>
            {Object.entries(t.status).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectField>
        </ActionForm>
      </section>
    </>
  );
}
