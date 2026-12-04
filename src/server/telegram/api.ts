import "server-only";

/**
 * Minimal Telegram Bot API client (plain fetch, no SDK).
 * TELEGRAM_API_URL can point at a fake API in end-to-end tests; it defaults to Telegram.
 */

export type InlineButton = { text: string } & ({ callback_data: string } | { url: string });
export type InlineKeyboard = InlineButton[][];

type ReplyMarkup =
  | { inline_keyboard: InlineKeyboard }
  | {
      keyboard: { text: string; request_contact?: boolean }[][];
      resize_keyboard?: boolean;
      one_time_keyboard?: boolean;
    }
  | { remove_keyboard: true };

export function telegramConfig() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const username = process.env.TELEGRAM_BOT_USERNAME?.replace(/^@/, "");
  if (!token || !username) return null;
  return { token, username };
}

async function call(method: string, payload: Record<string, unknown>) {
  const config = telegramConfig();
  if (!config)
    throw new Error("Telegram is not configured (TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_USERNAME)");
  const base = (process.env.TELEGRAM_API_URL || "https://api.telegram.org").replace(/\/$/, "");
  const response = await fetch(`${base}/bot${config.token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await response.json().catch(() => null)) as {
    ok: boolean;
    description?: string;
  } | null;
  if (!body?.ok) throw new Error(`Telegram ${method}: ${body?.description ?? response.status}`);
  return body;
}

/** Sends an HTML-formatted message. Callers escape any user-supplied text. */
export function sendMessage(chatId: number, html: string, replyMarkup?: ReplyMarkup) {
  return call("sendMessage", {
    chat_id: chatId,
    text: html,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...(replyMarkup && { reply_markup: replyMarkup }),
  });
}

/** Replaces the text and buttons of a message the bot sent earlier (keeps the chat tidy). */
export async function editMessage(
  chatId: number,
  messageId: number,
  html: string,
  keyboard?: InlineKeyboard,
) {
  try {
    await call("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text: html,
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
      reply_markup: { inline_keyboard: keyboard ?? [] },
    });
  } catch (error) {
    // "message is not modified" (same button pressed twice) is harmless; anything else: new message.
    if (error instanceof Error && error.message.includes("not modified")) return;
    await sendMessage(chatId, html, keyboard && { inline_keyboard: keyboard });
  }
}

/** Stops the loading spinner on a pressed button; `text` shows as a small toast. */
export function answerCallback(callbackQueryId: string, text?: string) {
  return call("answerCallbackQuery", { callback_query_id: callbackQueryId, text });
}

export function setWebhook(url: string, secretToken: string) {
  return call("setWebhook", {
    url,
    secret_token: secretToken,
    allowed_updates: ["message", "callback_query"],
    drop_pending_updates: true,
  });
}
