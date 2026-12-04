"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";

import { FormField } from "@/components/form-field";
import { SlotRadios, type SlotOption } from "@/components/slot-radios";
import { Button } from "@/components/ui/button";

import { submitBooking, type BookingFormState } from "./actions";

const paymentOptions = [
  { value: "on_site", label: "Pay at the salon", hint: "Card or cash after your appointment." },
  {
    value: "online",
    label: "Pay online now",
    hint: "Demo payment page: no real card or money involved.",
  },
] as const;

type BookingFormProps = {
  serviceId: string;
  staffId: string;
  dateLabel: string;
  slots: SlotOption[];
  prefill: { customerName?: string; customerEmail?: string };
  /** Whether "pay online now" is offered (a payment provider is configured). */
  onlinePayments: boolean;
};

export function BookingForm({
  serviceId,
  staffId,
  dateLabel,
  slots,
  prefill,
  onlinePayments,
}: BookingFormProps) {
  const [state, action, pending] = useActionState<BookingFormState, FormData>(submitBooking, {});
  const router = useRouter();

  // After a failed attempt (e.g. the slot was just taken), reload the free times.
  useEffect(() => {
    if (state.error) router.refresh();
  }, [state.attempt, state.error, router]);

  if (slots.length === 0) {
    return (
      <p className="rounded-lg border bg-muted/50 p-4">
        No free times on {dateLabel}. Please choose another date.
      </p>
    );
  }

  const values = { ...prefill, ...state.values };
  const timeError = state.fieldErrors?.startsAt?.[0];

  return (
    <form action={action} className="grid gap-8" noValidate>
      <input type="hidden" name="serviceId" value={serviceId} />
      <input type="hidden" name="staffId" value={staffId} />

      <SlotRadios slots={slots} legend={`Free times on ${dateLabel}`} error={timeError} />

      <fieldset className="grid gap-5 sm:max-w-sm">
        <legend className="mb-3 font-medium">Your details</legend>
        <FormField
          id="customerName"
          name="customerName"
          label="Full name"
          autoComplete="name"
          required
          defaultValue={values.customerName}
          errors={state.fieldErrors?.customerName}
        />
        <FormField
          id="customerEmail"
          name="customerEmail"
          type="email"
          label="Email"
          autoComplete="email"
          required
          hint="We will send the confirmation and a cancellation link here."
          defaultValue={values.customerEmail}
          errors={state.fieldErrors?.customerEmail}
        />
        <FormField
          id="customerPhone"
          name="customerPhone"
          type="tel"
          label="Phone"
          autoComplete="tel"
          required
          defaultValue={values.customerPhone}
          errors={state.fieldErrors?.customerPhone}
        />
      </fieldset>

      {onlinePayments && (
        <fieldset className="grid gap-3 sm:max-w-sm">
          <legend className="mb-3 font-medium">Payment</legend>
          {paymentOptions.map((option) => (
            <label
              key={option.value}
              className="flex cursor-pointer gap-3 rounded-lg border p-3 has-checked:border-primary has-checked:bg-muted/50 has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
            >
              <input
                type="radio"
                name="paymentMethod"
                value={option.value}
                defaultChecked={option.value === (state.values?.paymentMethod ?? "on_site")}
                className="mt-1 size-4 accent-primary"
              />
              <span className="grid gap-0.5">
                <span className="text-sm font-medium">{option.label}</span>
                <span className="text-sm text-muted-foreground">{option.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}

      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}

      <div>
        <Button type="submit" size="lg" className="h-10 px-6" disabled={pending}>
          {pending ? "Booking…" : "Confirm booking"}
        </Button>
      </div>
    </form>
  );
}
