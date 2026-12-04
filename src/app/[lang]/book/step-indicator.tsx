import { getT } from "@/i18n/server";
import { cn } from "@/lib/utils";

/** "Step 2 of 3" progress, announced to screen readers via aria-current. */
export async function StepIndicator({ current }: { current: 1 | 2 | 3 }) {
  const { t } = await getT();
  return (
    <ol className="flex gap-2 text-sm" aria-label={t.book.progress}>
      {t.book.steps.map((label, index) => {
        const step = index + 1;
        return (
          <li
            key={label}
            aria-current={step === current ? "step" : undefined}
            className={cn(
              "flex flex-1 flex-col gap-1.5 border-t-4 pt-2",
              step < current && "border-primary/60 text-muted-foreground",
              step === current && "border-primary font-medium",
              step > current && "border-muted text-muted-foreground",
            )}
          >
            <span className="text-xs">{t.book.step(step)}</span>
            {label}
          </li>
        );
      })}
    </ol>
  );
}
