/** Business rules for online booking. Kept in one place so they are easy to explain and change. */
export const bookingRules = {
  /** Offered start times are this many minutes apart (09:00, 09:15, …). */
  slotStepMin: 15,
  /** Customers cannot book an appointment that starts sooner than this. */
  minNoticeMin: 60,
  /** How far ahead customers can book. */
  maxDaysAhead: 60,
  /** How many times a customer can move one booking online (after that: contact the salon). */
  maxReschedules: 3,
  /** How many days the booking calendar shows at once. */
  calendarDays: 14,
  /** Prices are stored in minor units (cents) of this currency. */
  currency: "EUR",
  /** Public booking form: attempts per IP address and per email address. */
  rateLimit: {
    perIp: { max: 5, windowSeconds: 10 * 60 },
    perEmail: { max: 3, windowSeconds: 60 * 60 },
  },
} as const;
