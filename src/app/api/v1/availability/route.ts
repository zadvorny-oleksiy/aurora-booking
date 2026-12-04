import { z } from "zod";

import { getSalonTimeZone } from "@/lib/env";
import { availabilityQuerySchema } from "@/lib/validation/availability";
import { staffChoiceSchema } from "@/lib/validation/booking";
import { getAvailability } from "@/server/availability";
import { fail, handle, ok } from "@/server/api/http";

const querySchema = z.object({
  serviceId: availabilityQuerySchema.shape.serviceId,
  staffId: staffChoiceSchema.default("any"),
  date: availabilityQuerySchema.shape.date,
});

/**
 * Free start times on one day: `?serviceId=<uuid>&staffId=<uuid|any>&date=YYYY-MM-DD`.
 * `date` is a calendar day in the salon's time zone; times in the answer are UTC.
 */
export const GET = handle("availability", async (request: Request) => {
  const params = new URL(request.url).searchParams;
  const query = querySchema.safeParse({
    serviceId: params.get("serviceId"),
    staffId: params.get("staffId") ?? undefined,
    date: params.get("date"),
  });
  if (!query.success) {
    return fail(
      "bad_request",
      "Expected serviceId (UUID), staffId (UUID or any) and date (YYYY-MM-DD).",
    );
  }
  const { serviceId, staffId, date } = query.data;
  const slots = await getAvailability({
    serviceId,
    staffId: staffId === "any" ? null : staffId,
    date,
  });
  return ok({ date, timeZone: getSalonTimeZone(), slots });
});
