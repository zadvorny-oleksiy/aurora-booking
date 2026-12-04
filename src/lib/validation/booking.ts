import { z } from "zod";

/** "any" = let the salon pick any free staff member. */
export const staffChoiceSchema = z.union([z.uuid(), z.literal("any")]);

export const createBookingSchema = z.object({
  serviceId: z.uuid(),
  staffId: staffChoiceSchema,
  startsAt: z.iso.datetime({ message: "Choose a time." }),
  customerName: z.string().trim().min(1, "Enter your name.").max(100, "Name is too long."),
  customerEmail: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Enter a valid email address.").max(254, "Email is too long.")),
  customerPhone: z
    .string()
    .trim()
    .regex(/^\+?[\d\s()-]+$/, "Use digits, spaces, +, - or brackets only.")
    .refine((value) => {
      const digits = value.replace(/\D/g, "").length;
      return digits >= 7 && digits <= 15;
    }, "Enter a phone number with 7–15 digits."),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;

/** "on_site" = pay at the salon (default); "online" = pay now through the payment provider. */
export const paymentMethodSchema = z.enum(["on_site", "online"], {
  message: "Choose how you want to pay.",
});

/** Cancellation token from an email link: 32 random bytes, base64url-encoded (43 characters). */
export const cancelTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export const bookingIdSchema = z.uuid();

/** A new start time for an existing booking (ISO, UTC). */
export const rescheduleStartSchema = z.iso.datetime({ message: "Choose a new time." });
