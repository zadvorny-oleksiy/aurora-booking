import { io } from "next/cache";
import Link from "@/components/locale-link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { ActionForm } from "@/components/admin/action-form";
import { Field } from "@/components/admin/field";
import { localized } from "@/i18n/config";
import { titleIn } from "@/i18n/metadata";
import { getT } from "@/i18n/server";
import { getSalonTimeZone } from "@/lib/env";
import { formatDate } from "@/lib/format";
import { addDays, zonedDate } from "@/lib/zoned-time";
import { requireAdminArea } from "@/server/admin";

import {
  addTimeOff,
  deleteStaff,
  deleteTimeOff,
  updateStaff,
  updateStaffServices,
  updateWorkingHours,
} from "../actions";
import { StaffFields } from "../staff-fields";

export const generateMetadata = titleIn((t) => t.admin.staff.edit);

/** "09:00:00" → "09:00" for <input type="time">. */
const hhmm = (time: string) => time.slice(0, 5);

export default async function EditStaffPage({ params }: PageProps<"/[lang]/admin/staff/[id]">) {
  const context = await requireAdminArea();
  const { locale, t } = await getT();
  const ts = t.admin.staff;
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const { supabase, canWrite } = context;
  const readOnly = !canWrite;

  await io();
  const now = new Date().toISOString();
  const [staffResult, servicesResult, hoursResult, timeOffResult] = await Promise.all([
    supabase
      .from("staff")
      .select("id, name, bio, bio_uk, is_active, staff_services(service_id)")
      .eq("id", id.data)
      .maybeSingle(),
    supabase.from("services").select("id, name, name_uk, is_active").order("name"),
    supabase
      .from("working_hours")
      .select("weekday, start_time, end_time")
      .eq("staff_id", id.data)
      .order("start_time"),
    supabase
      .from("time_off")
      .select("id, starts_at, ends_at, reason")
      .eq("staff_id", id.data)
      .gt("ends_at", now)
      .order("starts_at"),
  ]);
  for (const result of [staffResult, servicesResult, hoursResult, timeOffResult]) {
    if (result.error) throw result.error;
  }
  const staff = staffResult.data;
  if (!staff) notFound();

  const timeZone = getSalonTimeZone();
  const offered = new Set(staff.staff_services.map((s) => s.service_id));
  const hoursByDay = (weekday: number) =>
    hoursResult.data!.filter((row) => row.weekday === weekday);

  return (
    <>
      <div className="grid gap-1">
        <Link
          href="/admin/staff"
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          {ts.all}
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">{staff.name}</h1>
      </div>

      <div className="grid gap-10 lg:grid-cols-2">
        <section className="grid content-start gap-4" aria-labelledby="profile-title">
          <h2 id="profile-title" className="text-xl font-semibold">
            {ts.profile}
          </h2>
          <ActionForm action={updateStaff} submitLabel={ts.saveProfile} readOnly={readOnly}>
            <input type="hidden" name="staffId" value={staff.id} />
            <StaffFields staff={staff} />
          </ActionForm>
        </section>

        <section className="grid content-start gap-4" aria-labelledby="services-title">
          <h2 id="services-title" className="text-xl font-semibold">
            {ts.services}
          </h2>
          <ActionForm
            action={updateStaffServices}
            submitLabel={ts.saveServices}
            readOnly={readOnly}
          >
            <input type="hidden" name="staffId" value={staff.id} />
            <fieldset className="grid gap-2">
              <legend className="sr-only">{ts.servicesLegend}</legend>
              {servicesResult.data!.map((service) => (
                <label key={service.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="serviceIds"
                    value={service.id}
                    defaultChecked={offered.has(service.id)}
                    className="size-4 accent-primary"
                  />
                  {localized(locale, service.name, service.name_uk)}
                  {!service.is_active && (
                    <span className="text-muted-foreground">{t.admin.inactive}</span>
                  )}
                </label>
              ))}
            </fieldset>
          </ActionForm>
        </section>

        <section className="grid content-start gap-4" aria-labelledby="hours-title">
          <div className="grid gap-1">
            <h2 id="hours-title" className="text-xl font-semibold">
              {ts.hours}
            </h2>
            <p className="text-sm text-muted-foreground">{ts.hoursHint(timeZone)}</p>
          </div>
          <ActionForm action={updateWorkingHours} submitLabel={ts.saveHours} readOnly={readOnly}>
            <input type="hidden" name="staffId" value={staff.id} />
            <div className="grid gap-3">
              {ts.weekdays.map((dayName, index) => {
                const weekday = index + 1;
                const rows = hoursByDay(weekday);
                return (
                  <fieldset
                    key={weekday}
                    className="grid items-end gap-2 sm:grid-cols-[6.5rem_1fr_1fr]"
                  >
                    <legend className="sr-only">{dayName}</legend>
                    <span aria-hidden className="pb-2 text-sm font-medium">
                      {dayName}
                    </span>
                    {[1, 2].map((part) => (
                      <div key={part} className="flex items-center gap-1">
                        <input
                          type="time"
                          name={`wh-${weekday}-${part}-start`}
                          aria-label={ts.intervalStart(dayName, part)}
                          defaultValue={rows[part - 1] ? hhmm(rows[part - 1].start_time) : ""}
                          className="h-10 w-full min-w-0 rounded-lg border border-input bg-background px-2 text-sm disabled:opacity-50"
                        />
                        <span aria-hidden>–</span>
                        <input
                          type="time"
                          name={`wh-${weekday}-${part}-end`}
                          aria-label={ts.intervalEnd(dayName, part)}
                          defaultValue={rows[part - 1] ? hhmm(rows[part - 1].end_time) : ""}
                          className="h-10 w-full min-w-0 rounded-lg border border-input bg-background px-2 text-sm disabled:opacity-50"
                        />
                      </div>
                    ))}
                  </fieldset>
                );
              })}
            </div>
          </ActionForm>
        </section>

        <section className="grid content-start gap-4" aria-labelledby="timeoff-title">
          <h2 id="timeoff-title" className="text-xl font-semibold">
            {ts.timeOff}
          </h2>
          {timeOffResult.data!.length === 0 ? (
            <p className="text-sm text-muted-foreground">{ts.noTimeOff}</p>
          ) : (
            <ul className="grid gap-2">
              {timeOffResult.data!.map((item) => {
                const from = zonedDate(new Date(item.starts_at), timeZone);
                const to = addDays(zonedDate(new Date(item.ends_at), timeZone), -1);
                return (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                  >
                    <span>
                      {from === to
                        ? formatDate(from, { locale })
                        : `${formatDate(from, { locale })} – ${formatDate(to, { locale })}`}
                      {item.reason && (
                        <span className="text-muted-foreground"> · {item.reason}</span>
                      )}
                    </span>
                    {canWrite && (
                      <ActionForm
                        action={deleteTimeOff}
                        submitLabel={ts.remove}
                        pendingLabel={ts.removing}
                        variant="outline"
                      >
                        <input type="hidden" name="staffId" value={staff.id} />
                        <input type="hidden" name="timeOffId" value={item.id} />
                      </ActionForm>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <ActionForm action={addTimeOff} submitLabel={ts.addTimeOff} readOnly={readOnly}>
            <input type="hidden" name="staffId" value={staff.id} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="from" name="from" type="date" label={ts.firstDay} required />
              <Field id="to" name="to" type="date" label={ts.lastDay} required />
            </div>
            <Field id="reason" name="reason" label={ts.reason} />
          </ActionForm>
        </section>
      </div>

      {canWrite && (
        <section className="grid max-w-xl gap-2 border-t pt-6" aria-labelledby="delete-title">
          <h2 id="delete-title" className="font-semibold">
            {ts.deleteTitle}
          </h2>
          <p className="text-sm text-muted-foreground">{ts.deleteHint}</p>
          <ActionForm
            action={deleteStaff}
            submitLabel={ts.delete}
            pendingLabel={t.admin.deleting}
            variant="destructive"
          >
            <input type="hidden" name="staffId" value={staff.id} />
          </ActionForm>
        </section>
      )}
    </>
  );
}
