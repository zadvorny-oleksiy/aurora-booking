"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";

import { SlotRadios, type SlotOption } from "@/components/slot-radios";
import { Button } from "@/components/ui/button";

export type RescheduleState = { error?: string; attempt?: number };

type RescheduleFormProps = {
  action: (prev: RescheduleState, formData: FormData) => Promise<RescheduleState>;
  /** Identifies the booking to the action: { token } or { bookingId }. */
  hidden: Record<string, string>;
  /** Texts in the page's language, ready-made by the server. */
  texts: { noFreeTimes: string; freeTimes: string; move: string; moving: string };
  slots: SlotOption[];
};

export function RescheduleForm({ action, hidden, texts, slots }: RescheduleFormProps) {
  const [state, formAction, pending] = useActionState<RescheduleState, FormData>(action, {});
  const router = useRouter();

  // After a failed attempt (e.g. the time was just taken), reload the free times.
  useEffect(() => {
    if (state.error) router.refresh();
  }, [state.attempt, state.error, router]);

  if (slots.length === 0) {
    return <p className="rounded-lg border bg-muted/50 p-4">{texts.noFreeTimes}</p>;
  }

  return (
    <form action={formAction} className="grid gap-6" noValidate>
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <SlotRadios slots={slots} legend={texts.freeTimes} />
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <div>
        <Button type="submit" size="lg" className="h-10 px-6" disabled={pending}>
          {pending ? texts.moving : texts.move}
        </Button>
      </div>
    </form>
  );
}
