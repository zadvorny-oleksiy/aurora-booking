import type { z } from "zod";

import { validationMessage, type Dictionary } from "@/i18n/dictionaries";

/** Result of an admin server action, shown by <ActionForm>. */
export type ActionState = { error?: string; message?: string; errors?: string[] };

/** Turns Zod issues into readable lines in the admin's language: "Price: Enter a valid price." */
export function zodErrors(
  error: z.ZodError,
  t: Dictionary,
  labels: Record<string, string> = {},
): ActionState {
  return {
    error: t.v.fixFollowing,
    errors: error.issues.map((issue) => {
      const field = String(issue.path[0] ?? "");
      const message = validationMessage(t, issue.message);
      return labels[field] ? `${labels[field]}: ${message}` : message;
    }),
  };
}
