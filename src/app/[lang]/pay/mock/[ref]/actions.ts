"use server";

import { z } from "zod";

import { redirectTo } from "@/i18n/server";
import { getPaymentProvider, getMockCheckout, settlePayment } from "@/server/payments";
import { mockRefPattern } from "@/server/payments/mock-provider";

const mockPaymentSchema = z.object({
  ref: z.string().regex(mockRefPattern),
  outcome: z.enum(["paid", "failed"]),
});

/**
 * Plays the part of the provider's webhook: "the customer paid" or "the customer gave up".
 * With a real provider this is a route handler that verifies the provider's signature first.
 */
export async function completeMockPayment(formData: FormData) {
  if (getPaymentProvider()?.name !== "mock") throw new Error("The mock provider is not active.");
  const input = mockPaymentSchema.safeParse({
    ref: formData.get("ref"),
    outcome: formData.get("outcome"),
  });
  if (!input.success) throw new Error("Invalid payment request.");

  // Already settled (double click, back button): just show the booking.
  const bookingId =
    (await settlePayment("mock", input.data.ref, input.data.outcome)) ??
    (await getMockCheckout(input.data.ref))?.bookingId;
  if (!bookingId) throw new Error("Payment not found.");

  return redirectTo(`/book/confirmed/${bookingId}`);
}
