"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";

import { cancelMyBooking, type CancelMyBookingState } from "./actions";

export function CancelBookingButton({ bookingId, label }: { bookingId: string; label: string }) {
  const [state, action, pending] = useActionState<CancelMyBookingState, FormData>(
    cancelMyBooking,
    {},
  );

  return (
    <form action={action} className="grid justify-items-start gap-2">
      <input type="hidden" name="bookingId" value={bookingId} />
      <Button type="submit" variant="destructive" disabled={pending} aria-label={`Cancel ${label}`}>
        {pending ? "Cancelling…" : "Cancel"}
      </Button>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
