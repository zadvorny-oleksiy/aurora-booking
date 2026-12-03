import type { z } from "zod";

/** Result of an admin server action, shown by <ActionForm>. */
export type ActionState = { error?: string; message?: string; errors?: string[] };

/** Turns Zod issues into readable lines: "Price: Enter a valid price." */
export function zodErrors(error: z.ZodError, labels: Record<string, string> = {}): ActionState {
  return {
    error: "Please fix the following:",
    errors: error.issues.map((issue) => {
      const field = String(issue.path[0] ?? "");
      return labels[field] ? `${labels[field]}: ${issue.message}` : issue.message;
    }),
  };
}
