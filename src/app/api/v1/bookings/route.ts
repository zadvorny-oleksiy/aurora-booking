import { after } from "next/server";
import { z } from "zod";

import { translateFieldErrors } from "@/i18n/dictionaries";
import { clientIpFrom } from "@/lib/api/request";
import { createBookingSchema } from "@/lib/validation/booking";
import { getApiCaller } from "@/server/api/auth";
import { toApiBooking } from "@/server/api/bookings";
import { fail, handle, ok, readJson, requestT } from "@/server/api/http";
import { createBooking, getBookingSummary, sendBookingConfirmation } from "@/server/bookings";

/**
 * Creates a booking. Guests and signed-in customers can book; with a valid Bearer token the
 * booking is linked to the account and shows up in "My bookings".
 *
 * Same path as the website: Zod validation, rate limits, free slots recalculated on the server,
 * and the database's exclusion constraint against double bookings.
 */
export const POST = handle("create booking", async (request: Request) => {
  const { locale, t } = requestT(request);
  const caller = await getApiCaller(request);
  if (caller.kind === "invalid") return fail("unauthorized", t.account.errors.signIn);

  const parsed = createBookingSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return fail(
      "validation_failed",
      "Some fields are invalid.",
      translateFieldErrors(t, z.flattenError(parsed.error).fieldErrors),
    );
  }

  const result = await createBooking(parsed.data, {
    clientIp: clientIpFrom(request.headers),
    customerId: caller.kind === "user" ? caller.userId : null,
    locale,
  });
  if (!result.ok) {
    return result.reason === "rate_limited"
      ? fail("rate_limited", t.book.rateLimited)
      : fail("slot_unavailable", t.book.slotTaken);
  }

  // The email (with the one-time manage link) goes out after the response.
  after(() =>
    sendBookingConfirmation(result.bookingId, result.cancelToken).catch((error) =>
      console.error("[email] booking confirmation:", error),
    ),
  );

  const summary = await getBookingSummary(result.bookingId, locale);
  if (!summary) throw new Error("Booking not found right after it was created");
  return ok(
    {
      booking: toApiBooking(
        {
          id: summary.id,
          status: summary.status,
          starts_at: summary.startsAt,
          ends_at: summary.endsAt,
          service_id: summary.serviceId,
          staff_id: summary.staffId,
          reschedule_count: summary.rescheduleCount,
          services: { name: summary.serviceName, name_uk: null, price_cents: summary.priceCents },
          staff: { name: summary.staffName },
        },
        locale,
      ),
    },
    201,
  );
});
