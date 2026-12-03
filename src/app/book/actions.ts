"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";

import { createBookingSchema } from "@/lib/validation/booking";
import { createBooking, sendBookingConfirmation } from "@/server/bookings";
import { getCurrentUserClaims } from "@/server/supabase";

export type BookingFormState = {
  error?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  /** Values to refill the form after an error. */
  values?: { customerName?: string; customerEmail?: string; customerPhone?: string };
  /** Changes on every failed attempt, so the page knows to reload the free slots. */
  attempt?: number;
};

function formString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/** Client IP for rate limiting. On Vercel, x-forwarded-for is set by the platform, not the client. */
async function getClientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

export async function submitBooking(
  prev: BookingFormState,
  formData: FormData,
): Promise<BookingFormState> {
  const values = {
    customerName: formString(formData, "customerName"),
    customerEmail: formString(formData, "customerEmail"),
    customerPhone: formString(formData, "customerPhone"),
  };
  const attempt = (prev.attempt ?? 0) + 1;

  const parsed = createBookingSchema.safeParse({
    ...values,
    serviceId: formString(formData, "serviceId"),
    staffId: formString(formData, "staffId"),
    startsAt: formString(formData, "startsAt"),
  });
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values, attempt };
  }

  const claims = await getCurrentUserClaims();
  const result = await createBooking(parsed.data, {
    clientIp: await getClientIp(),
    customerId: claims?.sub ?? null,
  });

  if (!result.ok) {
    const error =
      result.reason === "rate_limited"
        ? "Too many booking attempts. Please wait a few minutes and try again."
        : "Sorry, this time has just been taken. Please choose another one.";
    return { error, values, attempt };
  }

  // Send the email after the response, so the customer is not kept waiting. The booking is
  // already saved; a failed email is logged and does not undo it.
  after(() =>
    sendBookingConfirmation(result.bookingId, result.cancelToken).catch((error) =>
      console.error("[email] booking confirmation:", error),
    ),
  );

  redirect(`/book/confirmed/${result.bookingId}`);
}
