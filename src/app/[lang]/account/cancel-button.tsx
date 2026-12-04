"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";

import { cancelMyBooking, type CancelMyBookingState } from "./actions";

export function CancelBookingButton({
  bookingId,
  label,
  texts,
}: {
  bookingId: string;
  /** Accessible name, e.g. "Cancel Manicure with Sofia Kim, …". */
  label: string;
  texts: { cancel: string; cancelling: string };
}) {
  const [state, action, pending] = useActionState<CancelMyBookingState, FormData>(
    cancelMyBooking,
    {},
  );

  return (
    <form action={action} className="grid justify-items-start gap-2">
      <input type="hidden" name="bookingId" value={bookingId} />
      <Button type="submit" variant="destructive" disabled={pending} aria-label={label}>
        {pending ? texts.cancelling : texts.cancel}
      </Button>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
