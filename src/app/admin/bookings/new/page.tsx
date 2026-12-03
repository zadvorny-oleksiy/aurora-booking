import { io } from "next/cache";

import { ActionForm } from "@/components/admin/action-form";
import { Field, SelectField } from "@/components/admin/field";
import { getSalonTimeZone } from "@/lib/env";
import { formatDuration } from "@/lib/format";
import { zonedDate } from "@/lib/zoned-time";
import { requireAdminArea } from "@/server/admin";

import { createAdminBooking } from "../actions";

export const metadata = { title: "New booking" };

export default async function NewBookingPage() {
  const context = await requireAdminArea();
  const [services, staff] = await Promise.all([
    context.supabase
      .from("services")
      .select("id, name, duration_min")
      .eq("is_active", true)
      .order("name"),
    context.supabase.from("staff").select("id, name").eq("is_active", true).order("name"),
  ]);
  if (services.error) throw services.error;
  if (staff.error) throw staff.error;
  const timeZone = getSalonTimeZone();
  await io();
  const today = zonedDate(new Date(), timeZone);

  return (
    <>
      <div className="grid gap-1">
        <h1 className="text-3xl font-semibold tracking-tight">New booking</h1>
        <p className="text-muted-foreground">
          For bookings made by phone or in person. Times are in the salon&apos;s time zone (
          {timeZone}). The database rejects a time that overlaps another booking.
        </p>
      </div>
      <ActionForm
        action={createAdminBooking}
        submitLabel="Create booking"
        readOnly={!context.canWrite}
        className="max-w-xl"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField id="serviceId" name="serviceId" label="Service" required defaultValue="">
            <option value="" disabled>
              Choose…
            </option>
            {services.data.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({formatDuration(s.duration_min)})
              </option>
            ))}
          </SelectField>
          <SelectField id="staffId" name="staffId" label="Specialist" required defaultValue="">
            <option value="" disabled>
              Choose…
            </option>
            {staff.data.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </SelectField>
          <Field id="date" name="date" type="date" label="Date" required defaultValue={today} />
          <Field id="time" name="time" type="time" label="Start time" required step={300} />
        </div>
        <Field id="customerName" name="customerName" label="Customer name" required />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="customerEmail"
            name="customerEmail"
            type="email"
            label="Customer email"
            required
            hint="The confirmation with a cancellation link goes here."
          />
          <Field
            id="customerPhone"
            name="customerPhone"
            type="tel"
            label="Customer phone"
            required
          />
        </div>
      </ActionForm>
    </>
  );
}
