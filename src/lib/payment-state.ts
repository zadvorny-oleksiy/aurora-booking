export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";

/** null = no online payment was started: the customer pays at the salon. */
export type PaymentState = PaymentStatus | null;

/** One status for a booking with several checkout attempts: a successful one wins. */
export function paymentState(payments: { status: PaymentStatus }[]): PaymentState {
  for (const status of ["refunded", "paid", "pending", "failed"] as const) {
    if (payments.some((p) => p.status === status)) return status;
  }
  return null;
}

/** How the price line reads for the customer and in the admin panel. */
export function paymentLabel(state: PaymentState, bookingCancelled: boolean) {
  switch (state) {
    case "paid":
      return bookingCancelled ? "paid online, the salon will refund it" : "paid online";
    case "refunded":
      return "paid online, refunded";
    case "pending":
    case "failed":
      return "online payment not completed, pay at the salon";
    default:
      return "pay at the salon";
  }
}
