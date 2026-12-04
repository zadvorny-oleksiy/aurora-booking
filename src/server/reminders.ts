import "server-only";

import { bookingReminderEmail } from "@/lib/email-templates";
import { getSalonTimeZone } from "@/lib/env";
import { reminderWindow } from "@/lib/reminders";
import { emailData, emailSelect } from "@/server/bookings";
import { createCancelToken } from "@/server/cancel-tokens";
import { sendEmail } from "@/server/email";
import { notifyPush } from "@/server/push";
import { createAdminClient } from "@/server/supabase-admin";
import { notifyTelegram } from "@/server/telegram/notify";

export type ReminderRunResult = { date: string; sent: number; failed: number };

/**
 * Emails a reminder (and sends it to Telegram and the mobile app, if linked) to everyone with a confirmed appointment tomorrow (salon time).
 *
 * Each booking is claimed with one UPDATE that also checks `reminder_sent_at is null`, so two runs
 * at the same time can never send the same reminder twice. The same UPDATE issues a fresh cancel
 * token: only its hash is stored, so the original link cannot be re-sent — the reminder carries a
 * new one, and the old one stops working.
 *
 * At most once: if the email provider fails after the claim, the reminder is not retried (the
 * job runs daily and the window moves on). Failures are logged and counted.
 *
 * Secret-key client: this runs from a scheduled job with no signed-in user.
 */
export async function sendDueReminders(now = new Date()): Promise<ReminderRunResult> {
  const supabase = createAdminClient();
  const window = reminderWindow(now, getSalonTimeZone());

  const { data: due, error } = await supabase
    .from("bookings")
    .select("id")
    .eq("status", "confirmed")
    .is("reminder_sent_at", null)
    .gte("starts_at", window.start)
    .lt("starts_at", window.end)
    .gt("starts_at", now.toISOString());
  if (error) throw error;

  let sent = 0;
  let failed = 0;
  for (const { id } of due) {
    const cancel = createCancelToken();
    const { data: row, error: claimError } = await supabase
      .from("bookings")
      .update({
        reminder_sent_at: now.toISOString(),
        cancel_token_hash: cancel.hash,
      })
      .eq("id", id)
      .eq("status", "confirmed")
      .is("reminder_sent_at", null)
      .select(emailSelect)
      .maybeSingle();
    if (claimError) throw claimError;
    if (!row) continue; // claimed by another run, or cancelled in the meantime

    try {
      await Promise.all([
        sendEmail(row.customer_email, bookingReminderEmail(emailData(row, cancel.token))),
        notifyTelegram(row, "reminder", cancel.token),
        notifyPush(row, "reminder"),
      ]);
      sent++;
    } catch (e) {
      failed++;
      console.error("[email] reminder:", id, e);
    }
  }

  return { date: window.date, sent, failed };
}
