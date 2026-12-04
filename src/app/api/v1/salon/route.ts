import { bookingRules } from "@/lib/booking-rules";
import { getSalonTimeZone } from "@/lib/env";
import { handle, ok } from "@/server/api/http";

/** Salon settings the app needs to draw the booking calendar and format prices and times. */
export const GET = handle("salon", async () =>
  ok({
    name: "Aurora Studio",
    demo: true,
    timeZone: getSalonTimeZone(),
    currency: bookingRules.currency,
    calendarDays: bookingRules.calendarDays,
    maxDaysAhead: bookingRules.maxDaysAhead,
    maxReschedules: bookingRules.maxReschedules,
  }),
);
