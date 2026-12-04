import { bookingIdSchema } from "@/lib/validation/booking";
import { requireUser } from "@/server/api/auth";
import { getMyBooking } from "@/server/api/bookings";
import { fail, handle, ok, requestT } from "@/server/api/http";
import { cancelCustomerBooking } from "@/server/bookings";

/**
 * Cancels the signed-in customer's own upcoming booking (and emails the customer).
 * The UPDATE is pinned to this customer, so someone else's booking id simply finds nothing: 404.
 */
export const POST = handle(
  "cancel my booking",
  async (request: Request, { params }: RouteContext<"/api/v1/me/bookings/[id]/cancel">) => {
    const { locale, t } = requestT(request);
    const user = await requireUser(request);
    if (!user) return fail("unauthorized", t.account.errors.signIn);

    const id = bookingIdSchema.safeParse((await params).id);
    if (!id.success) return fail("not_found", t.account.errors.unknown);

    const cancelled = await cancelCustomerBooking(id.data, user.userId);
    if (!cancelled) {
      const exists = await getMyBooking(user.supabase, user.userId, id.data, locale);
      return exists
        ? fail("bad_request", t.account.errors.cannotCancel)
        : fail("not_found", t.account.errors.unknown);
    }
    return ok({ booking: await getMyBooking(user.supabase, user.userId, id.data, locale) });
  },
);
