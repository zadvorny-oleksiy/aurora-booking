export type SlotOption = {
  /** ISO start time in UTC — sent to the server, which re-checks it. */
  start: string;
  /** Local time label, e.g. "09:30". */
  label: string;
  /** For "any specialist": who is free at this time (shown as a hint). */
  staffNames: string[];
};

/** Free times as a radio group (name="startsAt"), styled as buttons. */
export function SlotRadios({
  slots,
  legend,
  error,
}: {
  slots: SlotOption[];
  legend: string;
  error?: string;
}) {
  return (
    <fieldset
      className="grid gap-3"
      aria-describedby={error ? "startsAt-error" : undefined}
      aria-invalid={error ? true : undefined}
    >
      <legend className="mb-3 font-medium">{legend}</legend>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6">
        {slots.map((slot) => (
          <label key={slot.start} className="relative">
            <input
              type="radio"
              name="startsAt"
              value={slot.start}
              required
              className="peer sr-only"
            />
            <span
              className="flex h-10 cursor-pointer items-center justify-center rounded-lg border text-sm font-medium tabular-nums transition-colors peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 hover:bg-muted peer-checked:hover:bg-primary/90"
              title={slot.staffNames.length ? `Free: ${slot.staffNames.join(", ")}` : undefined}
            >
              {slot.label}
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p id="startsAt-error" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
}
