import "server-only";

import { bookingRules } from "@/lib/booking-rules";
import { createAdminClient } from "@/server/supabase-admin";

import { mockProvider } from "./mock-provider";
import type { PaymentProvider } from "./provider";

/**
 * The configured provider, or null when only "pay at the salon" is offered.
 * PAYMENT_PROVIDER: "mock" (default in this demo) or "none". A real provider is one more case here.
 */
export function getPaymentProvider(): PaymentProvider | null {
  switch (process.env.PAYMENT_PROVIDER ?? "mock") {
    case "mock":
      return mockProvider;
    case "none":
      return null;
    default:
      throw new Error(`Unknown PAYMENT_PROVIDER: ${process.env.PAYMENT_PROVIDER}`);
  }
}

/**
 * Starts an online payment for a booking that was just created and returns the provider's
 * payment page. The amount comes from the database, never from the request.
 * Secret-key client: only server code may create or change payments.
 */
export async function startOnlinePayment(bookingId: string, returnUrl: string) {
  const provider = getPaymentProvider();
  if (!provider) throw new Error("Online payments are turned off.");

  const admin = createAdminClient();
  const { data: booking, error } = await admin
    .from("bookings")
    .select("services(name, price_cents), staff(name)")
    .eq("id", bookingId)
    .single();
  if (error) throw error;

  const { data: payment, error: insertError } = await admin
    .from("payments")
    .insert({
      booking_id: bookingId,
      provider: provider.name,
      amount_cents: booking.services.price_cents,
      currency: bookingRules.currency,
    })
    .select("id, amount_cents, currency")
    .single();
  if (insertError) throw insertError;

  const checkout = await provider.createCheckout({
    paymentId: payment.id,
    amountCents: payment.amount_cents,
    currency: payment.currency,
    description: `${booking.services.name} with ${booking.staff.name}`,
    returnUrl,
  });

  const { error: updateError } = await admin
    .from("payments")
    .update({ provider_ref: checkout.providerRef })
    .eq("id", payment.id);
  if (updateError) throw updateError;

  return checkout.url;
}

/**
 * Records the provider's verdict. The one place where a payment changes status; a real provider's
 * webhook handler calls it after verifying the signature.
 * Only a pending payment can be settled, in one atomic update, so a repeated webhook or a double
 * click does nothing. Returns the booking id, or null if there was nothing to settle.
 */
export async function settlePayment(
  provider: string,
  providerRef: string,
  outcome: "paid" | "failed",
) {
  const now = new Date().toISOString();
  const { data, error } = await createAdminClient()
    .from("payments")
    .update({
      status: outcome,
      updated_at: now,
      paid_at: outcome === "paid" ? now : null,
    })
    .eq("provider", provider)
    .eq("provider_ref", providerRef)
    .eq("status", "pending")
    .select("booking_id")
    .maybeSingle();
  if (error) throw error;
  return data?.booking_id ?? null;
}

/**
 * What the mock provider's payment page shows. Secret-key client: the unguessable checkout ref in
 * the URL is the authorization, like a real provider's checkout link.
 */
export async function getMockCheckout(providerRef: string) {
  const { data, error } = await createAdminClient()
    .from("payments")
    .select(
      "status, amount_cents, currency, booking_id, bookings(services(name, name_uk), staff(name))",
    )
    .eq("provider", "mock")
    .eq("provider_ref", providerRef)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    status: data.status,
    amountCents: data.amount_cents,
    currency: data.currency,
    bookingId: data.booking_id,
    serviceName: data.bookings.services.name,
    serviceNameUk: data.bookings.services.name_uk,
    staffName: data.bookings.staff.name,
  };
}
