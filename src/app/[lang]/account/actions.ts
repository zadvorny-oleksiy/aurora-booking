"use server";

import { getRequestT, revalidateLocalized } from "@/i18n/server";
import { bookingIdSchema } from "@/lib/validation/booking";
import { cancelCustomerBooking } from "@/server/bookings";
import { getCurrentUserClaims } from "@/server/supabase";

export type CancelMyBookingState = { error?: string };

export async function cancelMyBooking(
  _prev: CancelMyBookingState,
  formData: FormData,
): Promise<CancelMyBookingState> {
  const { t } = await getRequestT();
  const bookingId = bookingIdSchema.safeParse(formData.get("bookingId"));
  if (!bookingId.success) return { error: t.account.errors.unknown };

  const claims = await getCurrentUserClaims();
  if (!claims) return { error: t.account.errors.signIn };

  const cancelled = await cancelCustomerBooking(bookingId.data, claims.sub);
  if (!cancelled) return { error: t.account.errors.cannotCancel };

  revalidateLocalized("/account");
  return {};
}
