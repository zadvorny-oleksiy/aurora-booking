"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";

import type { RescheduleState } from "@/components/reschedule/reschedule-form";
import {
  bookingIdSchema,
  cancelTokenSchema,
  rescheduleStartSchema,
} from "@/lib/validation/booking";
import {
  rescheduleBooking,
  sendRescheduledEmail,
  type RescheduleResult,
  type RescheduleTarget,
} from "@/server/bookings";
import { getCurrentUserClaims } from "@/server/supabase";

/*
 * Moving a booking, from the email link (/manage/[token]/reschedule) or from the customer's account
 * (/account/bookings/[id]/reschedule). Both validate on the server and end in rescheduleBooking().
 */

/** Move a booking with the link from the email. */
export async function rescheduleWithToken(
  prev: RescheduleState,
  formData: FormData,
): Promise<RescheduleState> {
  const token = cancelTokenSchema.safeParse(formData.get("token"));
  if (!token.success) return { error: "This link is not valid.", attempt: next(prev) };
  return finishReschedule(prev, await moveOrError(formData, { kind: "token", token: token.data }));
}

/** Move a signed-in customer's own booking from their account. */
export async function rescheduleMyBooking(
  prev: RescheduleState,
  formData: FormData,
): Promise<RescheduleState> {
  const bookingId = bookingIdSchema.safeParse(formData.get("bookingId"));
  if (!bookingId.success) return { error: "Unknown booking.", attempt: next(prev) };
  const claims = await getCurrentUserClaims();
  if (!claims) return { error: "Please sign in again.", attempt: next(prev) };
  return finishReschedule(
    prev,
    await moveOrError(formData, {
      kind: "customer",
      bookingId: bookingId.data,
      customerId: claims.sub,
    }),
  );
}

async function moveOrError(
  formData: FormData,
  target: RescheduleTarget,
): Promise<RescheduleResult | { ok: false; reason: "invalid_time" }> {
  const startsAt = rescheduleStartSchema.safeParse(formData.get("startsAt"));
  if (!startsAt.success) return { ok: false, reason: "invalid_time" };
  return rescheduleBooking(target, startsAt.data);
}

const errors = {
  invalid_time: "Choose a new time.",
  not_allowed:
    "This booking can no longer be changed online (it may have been cancelled, moved or already started). Please contact the salon.",
  limit_reached: "This booking has been moved too many times online. Please contact the salon.",
  slot_unavailable: "Sorry, this time has just been taken. Please choose another one.",
} as const;

function finishReschedule(
  prev: RescheduleState,
  result: RescheduleResult | { ok: false; reason: "invalid_time" },
): RescheduleState {
  if (!result.ok) return { error: errors[result.reason], attempt: next(prev) };

  // The email carries the new manage link (the old one stopped working). Sent after the response.
  after(() =>
    sendRescheduledEmail(result.bookingId, result.manageToken, result.previousStartsAt).catch(
      (error) => console.error("[email] booking moved:", error),
    ),
  );
  redirect(`/book/confirmed/${result.bookingId}?moved=1`);
}

function next(prev: RescheduleState) {
  return (prev.attempt ?? 0) + 1;
}
