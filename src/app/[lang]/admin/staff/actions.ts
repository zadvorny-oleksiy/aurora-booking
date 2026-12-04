"use server";

import { updateTag } from "next/cache";
import { z } from "zod";

import { getRequestT, redirectTo, revalidateLocalized } from "@/i18n/server";
import { zodErrors, type ActionState } from "@/lib/action-state";
import { getSalonTimeZone } from "@/lib/env";
import { staffSchema, timeOffSchema, workingHoursSchema } from "@/lib/validation/admin";
import { addDays, zonedTimeToUtc } from "@/lib/zoned-time";
import { requireAdminWriter } from "@/server/admin";
import { CATALOG_TAG } from "@/server/catalog";

const FOREIGN_KEY_VIOLATION = "23503";

function text(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function staffId(formData: FormData) {
  return z.uuid().safeParse(formData.get("staffId"));
}

function refresh(id?: string) {
  updateTag(CATALOG_TAG);
  revalidateLocalized("/admin/staff");
  if (id) revalidateLocalized(`/admin/staff/${id}`);
}

function parseStaff(formData: FormData) {
  return staffSchema.safeParse({
    name: text(formData, "name"),
    bio: text(formData, "bio"),
    bioUk: text(formData, "bioUk"),
    isActive: formData.get("isActive") === "on",
  });
}

function staffRow(staff: z.infer<typeof staffSchema>) {
  return { name: staff.name, bio: staff.bio, bio_uk: staff.bioUk, is_active: staff.isActive };
}

export async function createStaff(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const auth = await requireAdminWriter();
  if (!auth.ok) return { error: auth.error };
  const { t } = await getRequestT();
  const ts = t.admin.staff;
  const parsed = parseStaff(formData);
  if (!parsed.success) return zodErrors(parsed.error, t, ts.labels);

  const { data, error } = await auth.context.supabase
    .from("staff")
    .insert(staffRow(parsed.data))
    .select("id")
    .single();
  if (error) throw error;

  refresh();
  return redirectTo(`/admin/staff/${data.id}`);
}

export async function updateStaff(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const auth = await requireAdminWriter();
  if (!auth.ok) return { error: auth.error };
  const { t } = await getRequestT();
  const ts = t.admin.staff;
  const id = staffId(formData);
  if (!id.success) return { error: ts.unknown };
  const parsed = parseStaff(formData);
  if (!parsed.success) return zodErrors(parsed.error, t, ts.labels);

  const { error } = await auth.context.supabase
    .from("staff")
    .update(staffRow(parsed.data))
    .eq("id", id.data);
  if (error) throw error;

  refresh(id.data);
  return { message: t.admin.saved };
}

export async function deleteStaff(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const auth = await requireAdminWriter();
  if (!auth.ok) return { error: auth.error };
  const { t } = await getRequestT();
  const ts = t.admin.staff;
  const id = staffId(formData);
  if (!id.success) return { error: ts.unknown };

  const { error } = await auth.context.supabase.from("staff").delete().eq("id", id.data);
  if (error?.code === FOREIGN_KEY_VIOLATION) {
    return { error: ts.hasBookings };
  }
  if (error) throw error;

  refresh();
  return redirectTo("/admin/staff");
}

export async function updateStaffServices(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const auth = await requireAdminWriter();
  if (!auth.ok) return { error: auth.error };
  const { t } = await getRequestT();
  const ts = t.admin.staff;
  const id = staffId(formData);
  const serviceIds = z.array(z.uuid()).safeParse(formData.getAll("serviceIds"));
  if (!id.success || !serviceIds.success) return { error: ts.invalidSelection };

  // One transaction in the database; RLS still applies (security invoker).
  const { error } = await auth.context.supabase.rpc("admin_set_staff_services", {
    p_staff_id: id.data,
    p_service_ids: serviceIds.data,
  });
  if (error) throw error;

  refresh(id.data);
  return { message: ts.servicesSaved };
}

export async function updateWorkingHours(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const auth = await requireAdminWriter();
  if (!auth.ok) return { error: auth.error };
  const { t } = await getRequestT();
  const ts = t.admin.staff;
  const id = staffId(formData);
  if (!id.success) return { error: ts.unknown };

  const rows: { weekday: number; start: string; end: string }[] = [];
  for (let weekday = 1; weekday <= 7; weekday++) {
    for (const part of [1, 2]) {
      const start = text(formData, `wh-${weekday}-${part}-start`);
      const end = text(formData, `wh-${weekday}-${part}-end`);
      if (!start && !end) continue;
      if (!start || !end) return { error: ts.bothEnds };
      rows.push({ weekday, start, end });
    }
  }
  const parsed = workingHoursSchema.safeParse(rows);
  if (!parsed.success) return zodErrors(parsed.error, t);

  const { error } = await auth.context.supabase.rpc("admin_set_working_hours", {
    p_staff_id: id.data,
    p_hours: parsed.data.map((r) => ({
      weekday: r.weekday,
      start_time: r.start,
      end_time: r.end,
    })),
  });
  if (error) throw error;

  refresh(id.data);
  return { message: ts.hoursSaved };
}

export async function addTimeOff(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const auth = await requireAdminWriter();
  if (!auth.ok) return { error: auth.error };
  const { t } = await getRequestT();
  const ts = t.admin.staff;
  const parsed = timeOffSchema.safeParse({
    staffId: text(formData, "staffId"),
    from: text(formData, "from"),
    to: text(formData, "to"),
    reason: text(formData, "reason"),
  });
  if (!parsed.success) return zodErrors(parsed.error, t, ts.labels);

  // Whole days in the salon's time zone: from 00:00 on the first day to 00:00 after the last.
  const timeZone = getSalonTimeZone();
  const { error } = await auth.context.supabase.from("time_off").insert({
    staff_id: parsed.data.staffId,
    starts_at: zonedTimeToUtc(parsed.data.from, 0, timeZone)!.toISOString(),
    ends_at: zonedTimeToUtc(addDays(parsed.data.to, 1), 0, timeZone)!.toISOString(),
    reason: parsed.data.reason,
  });
  if (error) throw error;

  refresh(parsed.data.staffId);
  return { message: ts.timeOffAdded };
}

export async function deleteTimeOff(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const auth = await requireAdminWriter();
  if (!auth.ok) return { error: auth.error };
  const { t } = await getRequestT();
  const ts = t.admin.staff;
  const id = z.uuid().safeParse(formData.get("timeOffId"));
  const staff = staffId(formData);
  if (!id.success || !staff.success) return { error: ts.unknownTimeOff };

  const { error } = await auth.context.supabase.from("time_off").delete().eq("id", id.data);
  if (error) throw error;

  refresh(staff.data);
  return { message: ts.removed };
}
