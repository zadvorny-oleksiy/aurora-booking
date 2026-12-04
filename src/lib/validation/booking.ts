import { z } from "zod";

// Error messages are keys of the `v` texts (src/i18n/en.ts), translated on the server.

/** "any" = let the salon pick any free staff member. */
export const staffChoiceSchema = z.union([z.uuid(), z.literal("any")]);

export const createBookingSchema = z.object({
  serviceId: z.uuid(),
  staffId: staffChoiceSchema,
  startsAt: z.iso.datetime({ message: "chooseTime" }),
  customerName: z.string().trim().min(1, "nameRequired").max(100, "nameTooLong"),
  customerEmail: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("emailInvalid").max(254, "emailTooLong")),
  customerPhone: z
    .string()
    .trim()
    .regex(/^\+?[\d\s()-]+$/, "phoneChars")
    .refine((value) => {
      const digits = value.replace(/\D/g, "").length;
      return digits >= 7 && digits <= 15;
    }, "phoneDigits"),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;

/** "on_site" = pay at the salon (default); "online" = pay now through the payment provider. */
export const paymentMethodSchema = z.enum(["on_site", "online"], {
  message: "choosePayment",
});

/** Cancellation token from an email link: 32 random bytes, base64url-encoded (43 characters). */
export const cancelTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export const bookingIdSchema = z.uuid();

/** A new start time for an existing booking (ISO, UTC). */
export const rescheduleStartSchema = z.iso.datetime({ message: "chooseTime" });
