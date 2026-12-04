-- Reminder emails the day before an appointment.
--
-- A daily job (Vercel Cron → /api/cron/reminders) emails everyone whose confirmed appointment is
-- tomorrow (salon time). `reminder_sent_at` is set by the same UPDATE that claims the booking, so a
-- reminder is never sent twice, even if two runs overlap. Moving a booking clears it again.

alter table public.bookings add column reminder_sent_at timestamptz;

comment on column public.bookings.reminder_sent_at is
  'When the day-before reminder was sent (null = not yet). Set atomically by the reminder job.';

-- The job looks for confirmed, not-yet-reminded bookings in a time window.
create index bookings_reminder_due_idx on public.bookings (starts_at)
  where status = 'confirmed' and reminder_sent_at is null;
