import { io } from "next/cache";

import { ActionForm } from "@/components/admin/action-form";
import { Field, SelectField } from "@/components/admin/field";
import { localized } from "@/i18n/config";
import { titleIn } from "@/i18n/metadata";
import { getT } from "@/i18n/server";
import { getSalonTimeZone } from "@/lib/env";
import { formatDuration } from "@/lib/format";
import { zonedDate } from "@/lib/zoned-time";
import { requireAdminArea } from "@/server/admin";

import { createAdminBooking } from "../actions";

export const generateMetadata = titleIn((t) => t.admin.newBooking.title);

export default async function NewBookingPage() {
  const context = await requireAdminArea();
  const { locale, t } = await getT();
  const tn = t.admin.newBooking;
  const [services, staff] = await Promise.all([
    context.supabase
      .from("services")
      .select("id, name, name_uk, duration_min")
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
        <h1 className="text-3xl font-semibold tracking-tight">{tn.title}</h1>
        <p className="text-muted-foreground">{tn.intro(timeZone)}</p>
      </div>
      <ActionForm
        action={createAdminBooking}
        submitLabel={tn.create}
        readOnly={!context.canWrite}
        className="max-w-xl"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField id="serviceId" name="serviceId" label={tn.service} required defaultValue="">
            <option value="" disabled>
              {t.admin.choose}
            </option>
            {services.data.map((s) => (
              <option key={s.id} value={s.id}>
                {localized(locale, s.name, s.name_uk)} ({formatDuration(s.duration_min, locale)})
              </option>
            ))}
          </SelectField>
          <SelectField id="staffId" name="staffId" label={tn.specialist} required defaultValue="">
            <option value="" disabled>
              {t.admin.choose}
            </option>
            {staff.data.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </SelectField>
          <Field id="date" name="date" type="date" label={tn.date} required defaultValue={today} />
          <Field id="time" name="time" type="time" label={tn.startTime} required step={300} />
        </div>
        <Field id="customerName" name="customerName" label={tn.customerName} required />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="customerEmail"
            name="customerEmail"
            type="email"
            label={tn.customerEmail}
            required
            hint={tn.customerEmailHint}
          />
          <Field
            id="customerPhone"
            name="customerPhone"
            type="tel"
            label={tn.customerPhone}
            required
          />
        </div>
      </ActionForm>
    </>
  );
}
