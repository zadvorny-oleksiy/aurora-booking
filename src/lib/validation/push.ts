import { z } from "zod";

/** An Expo push token, e.g. "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]". */
export const expoPushTokenSchema = z
  .string()
  .regex(/^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,}\]$/, "Not an Expo push token.");

export const registerPushTokenSchema = z.object({
  token: expoPushTokenSchema,
  platform: z.enum(["ios", "android"]),
  locale: z.enum(["en", "uk"]).default("en"),
});

export const removePushTokenSchema = z.object({ token: expoPushTokenSchema });
