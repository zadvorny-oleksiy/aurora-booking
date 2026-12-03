import "server-only";

/**
 * The only thing the booking flow knows about a payment provider. Stripe, LiqPay, WayForPay
 * etc. each get one implementation of this interface; the rest of the app does not change.
 *
 * The flow is the same for every hosted-checkout provider:
 * 1. `createCheckout` asks the provider for a payment page and returns its URL;
 * 2. the customer pays on the provider's page;
 * 3. the provider tells the server the result (a signed webhook for real providers, a server
 *    action for the mock) and the server calls `settlePayment` — the browser's word is never
 *    taken for it.
 */
export interface PaymentProvider {
  /** Stored in `payments.provider`, e.g. "mock", "stripe". */
  readonly name: string;
  createCheckout(request: CheckoutRequest): Promise<Checkout>;
}

export type CheckoutRequest = {
  /** Our payment id — real providers echo it back in the webhook (Stripe: `metadata`). */
  paymentId: string;
  amountCents: number;
  /** ISO 4217, e.g. "EUR". */
  currency: string;
  /** Shown on the provider's page, e.g. "Women's haircut with Olivia Hart". */
  description: string;
  /** Where the provider sends the customer afterwards, whatever the outcome. */
  returnUrl: string;
};

export type Checkout = {
  /** The provider's id for this checkout (Stripe: Checkout Session id). */
  providerRef: string;
  /** The provider's payment page. */
  url: string;
};
