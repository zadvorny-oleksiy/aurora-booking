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

type PaymentTexts = {
  paid: string;
  paidCancelled: string;
  refunded: string;
  notCompleted: string;
  atSalon: string;
};

/** How the price line reads for the customer and in the admin panel (texts: `t.payment`). */
export function paymentLabel(state: PaymentState, bookingCancelled: boolean, t: PaymentTexts) {
  switch (state) {
    case "paid":
      return bookingCancelled ? t.paidCancelled : t.paid;
    case "refunded":
      return t.refunded;
    case "pending":
    case "failed":
      return t.notCompleted;
    default:
      return t.atSalon;
  }
}
