"use server";

import { getRequestT } from "@/i18n/server";
import { cancelTokenSchema } from "@/lib/validation/booking";
import { cancelBookingByToken } from "@/server/bookings";

export type CancelState = { done?: boolean; error?: string };

export async function cancelBooking(_prev: CancelState, formData: FormData): Promise<CancelState> {
  const { t } = await getRequestT();
  const token = cancelTokenSchema.safeParse(formData.get("token"));
  if (!token.success) return { error: t.manage.invalidLink };

  const cancelled = await cancelBookingByToken(token.data);
  if (!cancelled) return { error: t.manage.cannotCancel };
  return { done: true };
}
