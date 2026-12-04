import { timingSafeEqual } from "node:crypto";

import { telegramUpdateSchema } from "@/lib/validation/telegram";
import { telegramConfig } from "@/server/telegram/api";
import { handleTelegramUpdate } from "@/server/telegram/bot";

/**
 * Telegram sends every bot update here (registered with `npm run telegram:setup`).
 * Telegram includes the secret we gave it in `X-Telegram-Bot-Api-Secret-Token`; requests without it
 * are rejected, so nobody else can talk to the bot logic directly.
 *
 * Always answers 200 to genuine requests, even if handling failed: otherwise Telegram re-sends the
 * same update again and again. Errors are logged instead.
 */
export async function POST(request: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!telegramConfig() || !secret || secret.length < 16) {
    return Response.json({ error: "telegram bot is not configured" }, { status: 404 });
  }
  if (!matches(request.headers.get("x-telegram-bot-api-secret-token"), secret)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const update = telegramUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!update.success) return Response.json({ ok: true, ignored: true });

  try {
    await handleTelegramUpdate(update.data);
  } catch (error) {
    console.error("[telegram] update", update.data.update_id, error);
  }
  return Response.json({ ok: true });
}

function matches(header: string | null, secret: string) {
  if (!header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}
