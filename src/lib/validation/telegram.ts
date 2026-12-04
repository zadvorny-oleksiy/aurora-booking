import { z } from "zod";

/**
 * The parts of a Telegram Bot API "Update" the bot uses. Everything else is ignored (`z.object`
 * strips unknown keys). Updates come from Telegram, but they describe what a user typed, so they are
 * validated like any other input.
 */
const user = z.object({
  id: z.number().int(),
  is_bot: z.boolean().optional(),
  first_name: z.string().max(256),
  last_name: z.string().max(256).optional(),
  language_code: z.string().max(35).optional(),
});

const chat = z.object({ id: z.number().int(), type: z.string() });

const message = z.object({
  message_id: z.number().int(),
  chat,
  from: user.optional(),
  text: z.string().max(4096).optional(),
  contact: z
    .object({ phone_number: z.string().max(40), user_id: z.number().int().optional() })
    .optional(),
});

export const telegramUpdateSchema = z.object({
  update_id: z.number().int(),
  message: message.optional(),
  callback_query: z
    .object({
      id: z.string().max(100),
      from: user,
      message: z.object({ message_id: z.number().int(), chat }).optional(),
      data: z.string().max(64).optional(),
    })
    .optional(),
});

export type TelegramUpdate = z.infer<typeof telegramUpdateSchema>;
export type TelegramUser = z.infer<typeof user>;

/** /start payload that links a website booking: 32 random bytes, base64url (43 characters). */
export const telegramLinkCodeSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
