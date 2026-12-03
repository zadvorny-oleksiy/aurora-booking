import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";
import { getMockCheckout, getPaymentProvider } from "@/server/payments";
import { mockRefPattern } from "@/server/payments/mock-provider";

import { completeMockPayment } from "./actions";

export const metadata: Metadata = {
  title: "Demo payment",
  robots: { index: false, follow: false },
  // The checkout ref is in the URL: never send it to other sites in the Referer header.
  referrer: "no-referrer",
};

/**
 * The mock provider's "hosted payment page". A real provider (Stripe Checkout, LiqPay…) shows its
 * own page on its own domain instead; nothing here asks for card details.
 */
export default function MockPaymentPage({ params }: PageProps<"/pay/mock/[ref]">) {
  return (
    <main className="mx-auto grid w-full max-w-md flex-1 content-start gap-6 px-4 py-10 sm:px-6">
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Checkout params={params} />
      </Suspense>
    </main>
  );
}

async function Checkout({ params }: Pick<PageProps<"/pay/mock/[ref]">, "params">) {
  const { ref } = await params;
  if (getPaymentProvider()?.name !== "mock" || !mockRefPattern.test(ref)) notFound();
  const checkout = await getMockCheckout(ref);
  if (!checkout) notFound();

  const amount = formatPrice(checkout.amountCents);

  return (
    <div className="grid gap-6 rounded-xl border-2 border-dashed p-6">
      <div className="grid gap-1">
        <p className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
          Demo payment provider
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">Pay Aurora Studio</h1>
        <p className="text-sm text-muted-foreground">
          This page stands in for a real payment provider such as Stripe. No card details are asked
          for and no money moves.
        </p>
      </div>

      <dl className="grid gap-3 rounded-lg bg-muted/50 p-4 sm:grid-cols-[6rem_1fr]">
        <dt className="text-sm text-muted-foreground">For</dt>
        <dd>{checkout.description}</dd>
        <dt className="text-sm text-muted-foreground">Amount</dt>
        <dd className="text-lg font-semibold tabular-nums">{amount}</dd>
      </dl>

      {checkout.status === "pending" ? (
        <form action={completeMockPayment} className="grid gap-3">
          <input type="hidden" name="ref" value={ref} />
          <Button type="submit" name="outcome" value="paid" size="lg" className="h-11">
            Pay {amount}
          </Button>
          <Button
            type="submit"
            name="outcome"
            value="failed"
            variant="outline"
            size="lg"
            className="h-11"
          >
            Cancel and pay at the salon
          </Button>
        </form>
      ) : (
        <div className="grid gap-3">
          <p role="status">
            {checkout.status === "paid" ? "This payment is complete." : "This checkout has ended."}
          </p>
          <Link
            href={`/book/confirmed/${checkout.bookingId}`}
            className={buttonVariants({ size: "lg" })}
          >
            View your booking
          </Link>
        </div>
      )}
    </div>
  );
}
