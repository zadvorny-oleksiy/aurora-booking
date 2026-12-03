import type { Enums } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";

export const bookingStatusLabels: Record<Enums<"booking_status">, string> = {
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No-show",
};

const styles: Record<Enums<"booking_status">, string> = {
  confirmed: "border-primary/30 bg-primary/5",
  completed: "border-transparent bg-muted text-muted-foreground",
  cancelled: "border-transparent bg-muted text-muted-foreground line-through",
  no_show: "border-destructive/30 bg-destructive/10 text-destructive",
};

export function StatusBadge({ status }: { status: Enums<"booking_status"> }) {
  return (
    <span className={cn("rounded-full border px-2 py-0.5 text-xs font-medium", styles[status])}>
      {bookingStatusLabels[status]}
    </span>
  );
}
