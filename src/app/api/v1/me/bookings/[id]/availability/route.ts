import { z } from "zod";

import { getSalonTimeZone } from "@/lib/env";
import { bookingIdSchema } from "@/lib/validation/booking";
import { requireUser } from "@/server/api/auth";
import { getMyBooking } from "@/server/api/bookings";
import { fail, handle, ok, requestT } from "@/server/api/http";
import { getAvailability } from "@/server/availability";

/**
 * Free times to move one of the customer's bookings to: same service, same specialist, and the
 * booking's own current time does not count as busy. `?date=YYYY-MM-DD` (salon time zone).
 */
export const GET = handle(
  "reschedule availability",
  async (request: Request, { params }: RouteContext<"/api/v1/me/bookings/[id]/availability">) => {
    const { locale, t } = requestT(request);
    const user = await requireUser(request);
    if (!user) return fail("unauthorized", t.account.errors.signIn);

    const id = bookingIdSchema.safeParse((await params).id);
    const booking = id.success && (await getMyBooking(user.supabase, user.userId, id.data, locale));
    if (!booking) return fail("not_found", t.account.errors.unknown);

    const date = z.iso.date().safeParse(new URL(request.url).searchParams.get("date"));
    if (!date.success) return fail("bad_request", "date must be YYYY-MM-DD.");

    const slots = booking.canReschedule
      ? await getAvailability(
          { serviceId: booking.serviceId, staffId: booking.staffId, date: date.data },
          new Date(),
          { excludeBookingId: booking.id },
        )
      : [];
    // The booking's current time is not a "new" time.
    const free = slots.filter(
      (s) => new Date(s.start).getTime() !== new Date(booking.startsAt).getTime(),
    );
    return ok({ date: date.data, timeZone: getSalonTimeZone(), slots: free });
  },
);
