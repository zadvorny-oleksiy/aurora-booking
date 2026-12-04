import { bookingIdSchema } from "@/lib/validation/booking";
import { requireUser } from "@/server/api/auth";
import { getMyBooking } from "@/server/api/bookings";
import { fail, handle, ok, requestT } from "@/server/api/http";

/** One of the signed-in customer's bookings. Someone else's booking is a 404, as if it did not exist. */
export const GET = handle(
  "my booking",
  async (request: Request, { params }: RouteContext<"/api/v1/me/bookings/[id]">) => {
    const { locale, t } = requestT(request);
    const user = await requireUser(request);
    if (!user) return fail("unauthorized", t.account.errors.signIn);

    const id = bookingIdSchema.safeParse((await params).id);
    const booking = id.success && (await getMyBooking(user.supabase, user.userId, id.data, locale));
    if (!booking) return fail("not_found", t.account.errors.unknown);
    return ok({ booking });
  },
);
