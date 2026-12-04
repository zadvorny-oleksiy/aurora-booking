import { requireUser } from "@/server/api/auth";
import { listMyBookings } from "@/server/api/bookings";
import { fail, handle, ok, requestT } from "@/server/api/http";

/** The signed-in customer's bookings, newest first. Requires `Authorization: Bearer <token>`. */
export const GET = handle("my bookings", async (request: Request) => {
  const { locale, t } = requestT(request);
  const user = await requireUser(request);
  if (!user) return fail("unauthorized", t.account.errors.signIn);
  return ok({ bookings: await listMyBookings(user.supabase, user.userId, locale) });
});
