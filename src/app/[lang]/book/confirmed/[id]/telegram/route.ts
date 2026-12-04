import { NextResponse } from "next/server";
import { z } from "zod";

import { defaultLocale, isLocale, localePath } from "@/i18n/config";
import { createCancelToken } from "@/server/cancel-tokens";
import { createAdminClient } from "@/server/supabase-admin";
import { telegramConfig } from "@/server/telegram/api";

/**
 * "Get reminders in Telegram" on the confirmation page. Issues a one-time code for this booking and
 * sends the browser to the bot (t.me/<bot>?start=<code>); pressing Start in Telegram links the chat.
 *
 * Who may do this: whoever has the booking's confirmation page — the same rule as for viewing it
 * (the booking id is a random UUID shown only to the person who booked). A new code replaces the
 * previous one, and only its hash is stored.
 *
 * A plain GET link (not a form), because a form POST that redirects to another site is blocked by
 * our own Content-Security-Policy (form-action 'self').
 */
export async function GET(
  request: Request,
  ctx: RouteContext<"/[lang]/book/confirmed/[id]/telegram">,
) {
  const { id: rawId, lang } = await ctx.params;
  const id = z.uuid().safeParse(rawId);
  const config = telegramConfig();
  if (!id.success || !config) return new NextResponse("Not found", { status: 404 });

  const code = createCancelToken();
  // Secret-key client: guests cannot update bookings; the WHERE limits it to this upcoming booking.
  const { data, error } = await createAdminClient()
    .from("bookings")
    .update({ telegram_link_hash: code.hash })
    .eq("id", id.data)
    .eq("status", "confirmed")
    .gt("starts_at", new Date().toISOString())
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    const back = localePath(isLocale(lang) ? lang : defaultLocale, `/book/confirmed/${id.data}`);
    return NextResponse.redirect(new URL(back, request.url), 303);
  }

  return NextResponse.redirect(`https://t.me/${config.username}?start=${code.token}`, 303);
}
