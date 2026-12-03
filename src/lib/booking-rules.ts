/** Business rules for online booking. Kept in one place so they are easy to explain and change. */
export const bookingRules = {
  /** Offered start times are this many minutes apart (09:00, 09:15, …). */
  slotStepMin: 15,
  /** Customers cannot book an appointment that starts sooner than this. */
  minNoticeMin: 60,
  /** How far ahead customers can book. */
  maxDaysAhead: 60,
} as const;
