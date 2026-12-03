"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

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
  revalidatePath("/admin/staff");
  if (id) revalidatePath(`/admin/staff/${id}`);
}

function parseStaff(formData: FormData) {
  return staffSchema.safeParse({
    name: text(formData, "name"),
    bio: text(formData, "bio"),
    isActive: formData.get("isActive") === "on",
  });
}

export async function createStaff(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const auth = await requireAdminWriter();
  if (!auth.ok) return { error: auth.error };
  const parsed = parseStaff(formData);
  if (!parsed.success) return zodErrors(parsed.error, { name: "Name", bio: "Bio" });

  const { data, error } = await auth.context.supabase
    .from("staff")
    .insert({ name: parsed.data.name, bio: parsed.data.bio, is_active: parsed.data.isActive })
    .select("id")
    .single();
  if (error) throw error;

  refresh();
  redirect(`/admin/staff/${data.id}`);
}

export async function updateStaff(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const auth = await requireAdminWriter();
  if (!auth.ok) return { error: auth.error };
  const id = staffId(formData);
  if (!id.success) return { error: "Unknown specialist." };
  const parsed = parseStaff(formData);
  if (!parsed.success) return zodErrors(parsed.error, { name: "Name", bio: "Bio" });

  const { error } = await auth.context.supabase
    .from("staff")
    .update({ name: parsed.data.name, bio: parsed.data.bio, is_active: parsed.data.isActive })
    .eq("id", id.data);
  if (error) throw error;

  refresh(id.data);
  return { message: "Saved." };
}

export async function deleteStaff(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const auth = await requireAdminWriter();
  if (!auth.ok) return { error: auth.error };
  const id = staffId(formData);
  if (!id.success) return { error: "Unknown specialist." };

  const { error } = await auth.context.supabase.from("staff").delete().eq("id", id.data);
  if (error?.code === FOREIGN_KEY_VIOLATION) {
    return {
      error: "This specialist has bookings, so they cannot be deleted. Make them inactive.",
    };
  }
  if (error) throw error;

  refresh();
  redirect("/admin/staff");
}

export async function updateStaffServices(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const auth = await requireAdminWriter();
  if (!auth.ok) return { error: auth.error };
  const id = staffId(formData);
  const serviceIds = z.array(z.uuid()).safeParse(formData.getAll("serviceIds"));
  if (!id.success || !serviceIds.success) return { error: "Invalid selection." };

  // One transaction in the database; RLS still applies (security invoker).
  const { error } = await auth.context.supabase.rpc("admin_set_staff_services", {
    p_staff_id: id.data,
    p_service_ids: serviceIds.data,
  });
  if (error) throw error;

  refresh(id.data);
  return { message: "Services saved." };
}

export async function updateWorkingHours(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const auth = await requireAdminWriter();
  if (!auth.ok) return { error: auth.error };
  const id = staffId(formData);
  if (!id.success) return { error: "Unknown specialist." };

  const rows: { weekday: number; start: string; end: string }[] = [];
  for (let weekday = 1; weekday <= 7; weekday++) {
    for (const part of [1, 2]) {
      const start = text(formData, `wh-${weekday}-${part}-start`);
      const end = text(formData, `wh-${weekday}-${part}-end`);
      if (!start && !end) continue;
      if (!start || !end) return { error: "Fill in both the start and the end of each interval." };
      rows.push({ weekday, start, end });
    }
  }
  const parsed = workingHoursSchema.safeParse(rows);
  if (!parsed.success) return zodErrors(parsed.error);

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
  return { message: "Working hours saved. Existing bookings are not changed." };
}

export async function addTimeOff(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const auth = await requireAdminWriter();
  if (!auth.ok) return { error: auth.error };
  const parsed = timeOffSchema.safeParse({
    staffId: text(formData, "staffId"),
    from: text(formData, "from"),
    to: text(formData, "to"),
    reason: text(formData, "reason"),
  });
  if (!parsed.success) return zodErrors(parsed.error, { from: "From", to: "To", reason: "Reason" });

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
  return { message: "Time off added. Existing bookings in this period are not cancelled." };
}

export async function deleteTimeOff(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const auth = await requireAdminWriter();
  if (!auth.ok) return { error: auth.error };
  const id = z.uuid().safeParse(formData.get("timeOffId"));
  const staff = staffId(formData);
  if (!id.success || !staff.success) return { error: "Unknown time off." };

  const { error } = await auth.context.supabase.from("time_off").delete().eq("id", id.data);
  if (error) throw error;

  refresh(staff.data);
  return { message: "Removed." };
}
