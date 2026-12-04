import { after } from "next/server";
import { z } from "zod";

import { bookingIdSchema, rescheduleStartSchema } from "@/lib/validation/booking";
import { requireUser } from "@/server/api/auth";
import { getMyBooking } from "@/server/api/bookings";
import { fail, handle, ok, readJson, requestT } from "@/server/api/http";
import { rescheduleBooking, sendRescheduledEmail } from "@/server/bookings";

const bodySchema = z.object({ startsAt: rescheduleStartSchema });

/**
 * Moves the signed-in customer's own booking to another free time of the same specialist:
 * body `{ "startsAt": "<ISO time>" }`. Same rules as the website (move limit, free time
 * recalculated on the server, exclusion constraint against double bookings).
 */
export const POST = handle(
  "reschedule my booking",
  async (request: Request, { params }: RouteContext<"/api/v1/me/bookings/[id]/reschedule">) => {
    const { locale, t } = requestT(request);
    const user = await requireUser(request);
    if (!user) return fail("unauthorized", t.reschedule.errors.signIn);

    const id = bookingIdSchema.safeParse((await params).id);
    if (!id.success) return fail("not_found", t.reschedule.errors.unknown);

    const body = bodySchema.safeParse(await readJson(request));
    if (!body.success) {
      return fail("validation_failed", t.reschedule.errors.invalid_time, {
        startsAt: [t.reschedule.errors.invalid_time],
      });
    }

    const result = await rescheduleBooking(
      { kind: "customer", bookingId: id.data, customerId: user.userId },
      body.data.startsAt,
    );
    if (!result.ok) {
      if (result.reason === "slot_unavailable") {
        return fail("slot_unavailable", t.reschedule.errors.slot_unavailable);
      }
      if (result.reason === "limit_reached") {
        return fail("limit_reached", t.reschedule.errors.limit_reached);
      }
      const exists = await getMyBooking(user.supabase, user.userId, id.data, locale);
      return exists
        ? fail("bad_request", t.reschedule.errors.not_allowed)
        : fail("not_found", t.reschedule.errors.unknown);
    }

    // The email carries the new manage link (the old one stopped working).
    after(() =>
      sendRescheduledEmail(result.bookingId, result.manageToken, result.previousStartsAt).catch(
        (error) => console.error("[email] booking moved:", error),
      ),
    );
    return ok({ booking: await getMyBooking(user.supabase, user.userId, id.data, locale) });
  },
);
