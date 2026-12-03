"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";

import { cancelBooking, type CancelState } from "./actions";

export function CancelForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<CancelState, FormData>(cancelBooking, {});

  if (state.done) {
    return (
      <p role="status" className="rounded-lg border bg-muted/50 p-4">
        Your booking has been cancelled. We have sent you a confirmation email.
      </p>
    );
  }

  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="token" value={token} />
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <div>
        <Button type="submit" variant="destructive" size="lg" className="h-10" disabled={pending}>
          {pending ? "Cancelling…" : "Cancel booking"}
        </Button>
      </div>
    </form>
  );
}
