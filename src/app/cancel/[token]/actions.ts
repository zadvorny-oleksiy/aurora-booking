"use server";

import { cancelTokenSchema } from "@/lib/validation/booking";
import { cancelBookingByToken } from "@/server/bookings";

export type CancelState = { done?: boolean; error?: string };

export async function cancelBooking(_prev: CancelState, formData: FormData): Promise<CancelState> {
  const token = cancelTokenSchema.safeParse(formData.get("token"));
  if (!token.success) return { error: "This cancellation link is not valid." };

  const cancelled = await cancelBookingByToken(token.data);
  if (!cancelled) {
    return { error: "This booking can no longer be cancelled online. Please contact the salon." };
  }
  return { done: true };
}
