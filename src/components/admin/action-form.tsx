"use client";

import { useParams } from "next/navigation";
import { useActionState, useTransition, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import type { ActionState } from "@/lib/action-state";
import { cn } from "@/lib/utils";

type ActionFormProps = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  submitLabel: string;
  /** Default: "Saving…" in the page's language. */
  pendingLabel?: string;
  /** Demo admin: fields are disabled and the button is hidden. */
  readOnly?: boolean;
  variant?: "default" | "outline" | "destructive";
  className?: string;
  children?: ReactNode;
};

/**
 * Form for an admin server action. Submits via a transition instead of the `action` prop, so
 * React does not reset the fields — after a validation error the admin's input stays in place.
 */
export function ActionForm({
  action,
  submitLabel,
  pendingLabel,
  readOnly = false,
  variant = "default",
  className,
  children,
}: ActionFormProps) {
  const [state, formAction] = useActionState(action, {});
  const [pending, startTransition] = useTransition();
  const { lang } = useParams<{ lang?: string }>();
  const savingLabel = pendingLabel ?? (lang === "uk" ? "Зберігаємо…" : "Saving…");

  return (
    <form
      className={cn("grid gap-4", className)}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => formAction(formData));
      }}
    >
      <fieldset disabled={readOnly || pending} className="contents">
        {children}
      </fieldset>
      {state.error && (
        <div role="alert" className="text-sm text-destructive">
          <p>{state.error}</p>
          {state.errors && state.errors.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {state.errors.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {state.message && !state.error && (
        <p role="status" className="text-sm text-muted-foreground">
          {state.message}
        </p>
      )}
      {!readOnly && (
        <div>
          <Button type="submit" variant={variant} disabled={pending}>
            {pending ? savingLabel : submitLabel}
          </Button>
        </div>
      )}
    </form>
  );
}
