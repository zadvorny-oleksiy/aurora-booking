import { z } from "zod";

import { staffChoiceSchema } from "@/lib/validation/booking";

/**
 * The booking-in-progress of one Telegram chat. Stored as JSON in the database between messages and
 * parsed again on every update, so a malformed or outdated row simply starts the conversation over.
 */
export const sessionSchema = z.object({
  /** What the bot is waiting for next. */
  step: z.enum(["service", "staff", "date", "time", "phone", "email", "confirm"]),
  serviceId: z.uuid().optional(),
  staffId: staffChoiceSchema.optional(),
  date: z.iso.date().optional(),
  startsAt: z.iso.datetime().optional(),
  name: z.string().max(100).optional(),
  phone: z.string().max(30).optional(),
  email: z.string().max(254).optional(),
});

export type Session = z.infer<typeof sessionSchema>;

export function parseSession(value: unknown): Session | null {
  const parsed = sessionSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Name for the booking from the Telegram profile (people can change it later at the salon). */
export function nameFromProfile(from: { first_name: string; last_name?: string }) {
  const name = [from.first_name, from.last_name].filter(Boolean).join(" ").trim();
  return (name || "Telegram user").slice(0, 100);
}

/** Text for Telegram's HTML parse mode: only <, > and & need escaping. */
export function escapeTelegramHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
