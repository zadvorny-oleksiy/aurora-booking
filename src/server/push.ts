import "server-only";

import { isLocale, localized } from "@/i18n/config";
import { getSalonTimeZone } from "@/lib/env";
import { deadTokens, pushMessage, type PushKind } from "@/lib/push";
import { createAdminClient } from "@/server/supabase-admin";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

/** A booking row with what a notification needs. */
export type PushRow = {
  id: string;
  customer_id: string | null;
  starts_at: string;
  services: { name: string; name_uk: string | null };
  staff: { name: string };
};

/**
 * Sends a notification about a booking to every device of its customer (guests have none).
 * Never throws: a failed push is logged, like a failed Telegram message, and never undoes the
 * action that caused it. Tokens Expo reports as gone are deleted.
 *
 * Secret-key client: runs from server jobs (reminders, admin actions), not as the customer.
 */
export async function notifyPush(row: PushRow, kind: PushKind) {
  if (!row.customer_id) return;
  try {
    const admin = createAdminClient();
    const { data: devices, error } = await admin
      .from("push_tokens")
      .select("token, locale")
      .eq("user_id", row.customer_id);
    if (error) throw error;
    if (devices.length === 0) return;

    const messages = devices.map((device) => {
      const locale = isLocale(device.locale) ? device.locale : "en";
      return pushMessage(
        kind,
        {
          id: row.id,
          serviceName: localized(locale, row.services.name, row.services.name_uk),
          staffName: row.staff.name,
          startsAt: row.starts_at,
          timeZone: getSalonTimeZone(),
        },
        locale,
        device.token,
      );
    });

    const response = await fetch(process.env.EXPO_PUSH_API_URL || EXPO_PUSH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(messages),
    });
    if (!response.ok) throw new Error(`Expo push service answered ${response.status}`);

    const gone = deadTokens(messages, await response.json());
    if (gone.length > 0) await admin.from("push_tokens").delete().in("token", gone);
  } catch (error) {
    console.error(`[push] ${kind} for booking ${row.id}:`, error);
  }
}
