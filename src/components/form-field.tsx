import type { ComponentProps } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type FormFieldProps = ComponentProps<"input"> & {
  id: string;
  label: string;
  errors?: string[];
  hint?: string;
};

/** Labelled input with accessible error and hint text. */
export function FormField({ id, label, errors, hint, ...inputProps }: FormFieldProps) {
  const hasError = Boolean(errors?.length);
  const describedBy = [hint && `${id}-hint`, hasError && `${id}-error`].filter(Boolean).join(" ");

  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        aria-invalid={hasError || undefined}
        aria-describedby={describedBy || undefined}
        className="h-10"
        {...inputProps}
      />
      {hint && !hasError && (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {hasError && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {errors![0]}
        </p>
      )}
    </div>
  );
}
