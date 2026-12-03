import { z } from "zod";

export const availabilityQuerySchema = z.object({
  serviceId: z.uuid(),
  /** A specific staff member, or null for "any staff member". */
  staffId: z.uuid().nullable(),
  /** Calendar day in the salon's time zone. */
  date: z.iso.date(),
});

export type AvailabilityQuery = z.infer<typeof availabilityQuerySchema>;
