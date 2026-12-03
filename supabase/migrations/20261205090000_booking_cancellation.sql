-- Stage 4: cancellation.
-- When a booking was cancelled (for the admin dashboard's "cancellations this week").
alter table public.bookings add column cancelled_at timestamptz;

-- A cancelled booking always has a cancellation time, and an active one never does.
-- Existing rows are all active ('confirmed') at this point, so the check holds for them.
alter table public.bookings
  add constraint bookings_cancelled_at_matches_status
  check ((status = 'cancelled') = (cancelled_at is not null));

-- Cancellation tokens are single-use: the hash is cleared on use, so it can be looked up quickly
-- among the remaining active tokens (the existing UNIQUE constraint already provides an index).
comment on column public.bookings.cancel_token_hash is
  'SHA-256 of the one-time cancellation token sent by email. Cleared when used.';
