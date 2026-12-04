import { z } from "zod";

import { createBookingSchema } from "@/lib/validation/booking";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "timeFormat");

export const bookingStatusSchema = z.enum(["confirmed", "completed", "cancelled", "no_show"]);

export const updateBookingStatusSchema = z.object({
  bookingId: z.uuid(),
  status: bookingStatusSchema,
});

/** Booking entered by an admin (e.g. the customer phoned). Times are salon-local. */
export const adminCreateBookingSchema = createBookingSchema
  .pick({ customerName: true, customerEmail: true, customerPhone: true })
  .extend({
    serviceId: z.uuid("chooseService"),
    staffId: z.uuid("chooseSpecialist"),
    date: z.iso.date("chooseDate"),
    time,
  });

/** "45" or "45.50" (euros) → 4550 cents. */
const price = z
  .string()
  .trim()
  .regex(/^\d{1,5}([.,]\d{1,2})?$/, "priceFormat")
  .transform((value) => Math.round(Number(value.replace(",", ".")) * 100));

/** Optional text: empty = null (for Ukrainian translations, null = show the English text). */
const optionalText = (max: number, tooLong: string) =>
  z
    .string()
    .trim()
    .max(max, tooLong)
    .transform((value) => value || null);

export const serviceSchema = z.object({
  name: z.string().trim().min(1, "enterName").max(100, "nameTooLong"),
  nameUk: optionalText(100, "nameTooLong"),
  description: optionalText(1000, "descriptionTooLong"),
  descriptionUk: optionalText(1000, "descriptionTooLong"),
  durationMin: z.coerce
    .number("durationRequired")
    .int("durationWhole")
    .min(5, "durationMin")
    .max(480, "durationMax"),
  price,
  isActive: z.boolean(),
});

export const staffSchema = z.object({
  name: z.string().trim().min(1, "enterName").max(100, "nameTooLong"),
  bio: optionalText(1000, "bioTooLong"),
  bioUk: optionalText(1000, "bioTooLong"),
  isActive: z.boolean(),
});

/** Up to two intervals per weekday (the gap between them is a break). */
export const workingHoursSchema = z
  .array(
    z
      .object({ weekday: z.number().int().min(1).max(7), start: time, end: time })
      .refine((row) => row.end > row.start, "endAfterStart"),
  )
  .superRefine((rows, ctx) => {
    for (const a of rows) {
      for (const b of rows) {
        if (a !== b && a.weekday === b.weekday && a.start < b.end && b.start < a.end) {
          ctx.addIssue({ code: "custom", message: "noOverlap" });
          return;
        }
      }
    }
  });

export const timeOffSchema = z
  .object({
    staffId: z.uuid(),
    from: z.iso.date("chooseFirstDay"),
    to: z.iso.date("chooseLastDay"),
    reason: z
      .string()
      .trim()
      .max(200, "reasonTooLong")
      .transform((value) => value || null),
  })
  .refine((v) => v.to >= v.from, { message: "lastBeforeFirst" });
