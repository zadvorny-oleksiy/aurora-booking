import { z } from "zod";

import { createBookingSchema } from "@/lib/validation/booking";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use the HH:MM format.");

export const bookingStatusSchema = z.enum(["confirmed", "completed", "cancelled", "no_show"]);

export const updateBookingStatusSchema = z.object({
  bookingId: z.uuid(),
  status: bookingStatusSchema,
});

/** Booking entered by an admin (e.g. the customer phoned). Times are salon-local. */
export const adminCreateBookingSchema = createBookingSchema
  .pick({ customerName: true, customerEmail: true, customerPhone: true })
  .extend({
    serviceId: z.uuid("Choose a service."),
    staffId: z.uuid("Choose a specialist."),
    date: z.iso.date("Choose a date."),
    time,
  });

/** "45" or "45.50" (euros) → 4550 cents. */
const price = z
  .string()
  .trim()
  .regex(/^\d{1,5}([.,]\d{1,2})?$/, "Enter a price like 45 or 45.50.")
  .transform((value) => Math.round(Number(value.replace(",", ".")) * 100));

export const serviceSchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(100, "Name is too long."),
  description: z
    .string()
    .trim()
    .max(1000, "Description is too long.")
    .transform((value) => value || null),
  durationMin: z.coerce
    .number("Enter the duration in minutes.")
    .int("Use whole minutes.")
    .min(5, "At least 5 minutes.")
    .max(480, "At most 8 hours."),
  price,
  isActive: z.boolean(),
});

export const staffSchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(100, "Name is too long."),
  bio: z
    .string()
    .trim()
    .max(1000, "Bio is too long.")
    .transform((value) => value || null),
  isActive: z.boolean(),
});

/** Up to two intervals per weekday (the gap between them is a break). */
export const workingHoursSchema = z
  .array(
    z
      .object({ weekday: z.number().int().min(1).max(7), start: time, end: time })
      .refine((row) => row.end > row.start, "The end time must be after the start time."),
  )
  .superRefine((rows, ctx) => {
    for (const a of rows) {
      for (const b of rows) {
        if (a !== b && a.weekday === b.weekday && a.start < b.end && b.start < a.end) {
          ctx.addIssue({ code: "custom", message: "Intervals on the same day must not overlap." });
          return;
        }
      }
    }
  });

export const timeOffSchema = z
  .object({
    staffId: z.uuid(),
    from: z.iso.date("Choose the first day."),
    to: z.iso.date("Choose the last day."),
    reason: z
      .string()
      .trim()
      .max(200, "Reason is too long.")
      .transform((value) => value || null),
  })
  .refine((v) => v.to >= v.from, { message: "The last day must not be before the first day." });
