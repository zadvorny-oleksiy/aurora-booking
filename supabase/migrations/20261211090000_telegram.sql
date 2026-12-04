-- Telegram bot: booking in a chat, and booking notifications in Telegram.
--
-- 1. A booking can be linked to a Telegram chat. Then confirmations, reminders, moves and
--    cancellations are also sent there. Bookings made in the bot are linked automatically; a booking
--    made on the website is linked with a one-time code in a t.me deep link (only its hash is stored).
-- 2. The bot's conversation state ("chose a service, now picking a specialist") lives in a table,
--    because the webhook runs on serverless functions with no memory between requests.
--
-- Only server code (secret key) touches either. Guests and customers get no access through the API.

alter table public.bookings
  add column telegram_chat_id bigint,
  add column telegram_link_hash text unique;

comment on column public.bookings.telegram_chat_id is
  'Telegram chat that gets notifications about this booking (null = email only).';
comment on column public.bookings.telegram_link_hash is
  'SHA-256 of the one-time code that links the booking to a chat (t.me/<bot>?start=<code>). Cleared when used.';

create index bookings_telegram_chat_id_idx on public.bookings (telegram_chat_id)
  where telegram_chat_id is not null;

create table public.telegram_sessions (
  chat_id bigint primary key,
  -- The booking-in-progress (validated with Zod in the app every time it is read).
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

comment on table public.telegram_sessions is
  'Conversation state of the Telegram bot, one row per private chat. Server-only.';

alter table public.telegram_sessions enable row level security;
-- No policies: no API role may read or write it.

revoke all on public.telegram_sessions from anon, authenticated, service_role;
grant select, insert, update, delete on public.telegram_sessions to service_role;

-- A conversation is deleted when the booking is made or cancelled; abandoned ones go after a day.
select cron.schedule(
  'telegram-sessions-cleanup',
  '30 3 * * *',
  $$delete from public.telegram_sessions where updated_at < now() - interval '1 day';$$
);
