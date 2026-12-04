import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { ActionForm } from "@/components/admin/action-form";
import { SelectField } from "@/components/admin/field";
import { bookingStatusLabels, StatusBadge } from "@/components/admin/status-badge";
import { getSalonTimeZone } from "@/lib/env";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { paymentLabel, paymentState } from "@/lib/payment-state";
import { zonedDate } from "@/lib/zoned-time";
import { requireAdminArea } from "@/server/admin";

import { updateBookingStatus } from "../actions";

export const metadata = { title: "Booking" };

export default async function AdminBookingPage({ params }: PageProps<"/admin/bookings/[id]">) {
  const context = await requireAdminArea();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();

  // RLS: admins and the demo admin may read every booking, including contact details.
  const { data: booking, error } = await context.supabase
    .from("bookings")
    .select(
      "id, status, starts_at, ends_at, created_at, cancelled_at, customer_name, customer_email, customer_phone, customer_id, reminder_sent_at, reschedule_count, telegram_chat_id, services(name, price_cents), staff(name), payments(status, provider)",
    )
    .eq("id", id.data)
    .maybeSingle();
  if (error) throw error;
  if (!booking) notFound();

  const timeZone = getSalonTimeZone();
  const day = zonedDate(new Date(booking.starts_at), timeZone);
  const rows: [string, React.ReactNode][] = [
    ["Status", <StatusBadge key="s" status={booking.status} />],
    ["Service", `${booking.services.name} · ${formatPrice(booking.services.price_cents)}`],
    [
      "Payment",
      <span key="pay" className="block first-letter:uppercase">
        {paymentLabel(paymentState(booking.payments), booking.status === "cancelled")}
        {booking.payments.length > 0 && ` (${booking.payments[0].provider})`}
      </span>,
    ],
    ["Specialist", booking.staff.name],
    ["Date", formatDate(day)],
    ["Time", `${formatTime(booking.starts_at, timeZone)}–${formatTime(booking.ends_at, timeZone)}`],
    ["Customer", booking.customer_name],
    [
      "Email",
      <a key="e" href={`mailto:${booking.customer_email}`} className="underline underline-offset-4">
        {booking.customer_email}
      </a>,
    ],
    [
      "Phone",
      <a key="p" href={`tel:${booking.customer_phone}`} className="underline underline-offset-4">
        {booking.customer_phone}
      </a>,
    ],
    ["Account", booking.customer_id ? "Registered customer" : "Guest"],
    ["Telegram", booking.telegram_chat_id ? "Notifications on" : "Not connected"],
    [
      "Booked",
      `${formatDate(zonedDate(new Date(booking.created_at), timeZone))}, ${formatTime(booking.created_at, timeZone)}`,
    ],
    [
      "Reminder",
      booking.reminder_sent_at
        ? `Sent ${formatDate(zonedDate(new Date(booking.reminder_sent_at), timeZone))}, ${formatTime(booking.reminder_sent_at, timeZone)}`
        : "Not sent yet (sent the day before)",
    ],
    [
      "Moved by customer",
      booking.reschedule_count === 0
        ? "No"
        : `${booking.reschedule_count} ${booking.reschedule_count === 1 ? "time" : "times"}`,
    ],
  ];

  return (
    <>
      <div className="grid gap-1">
        <Link
          href={`/admin/calendar?view=day&date=${day}`}
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          ← Back to {formatDate(day, { year: false })}
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">Booking</h1>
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
          Change status
        </h2>
        <ActionForm
          action={updateBookingStatus}
          submitLabel="Save status"
          readOnly={!context.canWrite}
        >
          <input type="hidden" name="bookingId" value={booking.id} />
          <SelectField id="status" name="status" label="Status" defaultValue={booking.status}>
            {Object.entries(bookingStatusLabels).map(([value, label]) => (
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
