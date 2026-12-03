"use server";

import { revalidatePath } from "next/cache";

import { bookingIdSchema } from "@/lib/validation/booking";
import { cancelCustomerBooking } from "@/server/bookings";
import { getCurrentUserClaims } from "@/server/supabase";

export type CancelMyBookingState = { error?: string };

export async function cancelMyBooking(
  _prev: CancelMyBookingState,
  formData: FormData,
): Promise<CancelMyBookingState> {
  const bookingId = bookingIdSchema.safeParse(formData.get("bookingId"));
  if (!bookingId.success) return { error: "Unknown booking." };

  const claims = await getCurrentUserClaims();
  if (!claims) return { error: "Please sign in again." };

  const cancelled = await cancelCustomerBooking(bookingId.data, claims.sub);
  if (!cancelled) return { error: "This booking can no longer be cancelled online." };

  revalidatePath("/account");
  return {};
}
