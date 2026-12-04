import { z } from "zod";

import { registerPushTokenSchema, removePushTokenSchema } from "@/lib/validation/push";
import { requireUser } from "@/server/api/auth";
import { fail, handle, ok, readJson, requestT } from "@/server/api/http";

/**
 * Registers this device for push notifications: `{ token, platform, locale }`. If the device was
 * registered to another account before, it moves to this one (see register_push_token in SQL).
 */
export const PUT = handle("register push token", async (request: Request) => {
  const { t } = requestT(request);
  const user = await requireUser(request);
  if (!user) return fail("unauthorized", t.account.errors.signIn);

  const body = registerPushTokenSchema.safeParse(await readJson(request));
  if (!body.success) {
    return fail("validation_failed", "Invalid push token.", z.flattenError(body.error).fieldErrors);
  }
  const { error } = await user.supabase.rpc("register_push_token", {
    p_token: body.data.token,
    p_platform: body.data.platform,
    p_locale: body.data.locale,
  });
  if (error) throw error;
  return ok({ registered: true });
});

/** Unregisters this device (on sign-out or when notifications are turned off): `{ token }`. */
export const DELETE = handle("remove push token", async (request: Request) => {
  const { t } = requestT(request);
  const user = await requireUser(request);
  if (!user) return fail("unauthorized", t.account.errors.signIn);

  const body = removePushTokenSchema.safeParse(await readJson(request));
  if (!body.success) return fail("validation_failed", "Invalid push token.");

  // RLS: deletes the row only if it belongs to this user.
  const { error } = await user.supabase.from("push_tokens").delete().eq("token", body.data.token);
  if (error) throw error;
  return ok({ registered: false });
});
