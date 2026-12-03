-- Stage 3: public booking.
--
-- 1. No double bookings, enforced by the database itself.
-- 2. A small rate limiter for the public booking form.
-- 3. Privileges for the server-side (secret key) client, which creates bookings.

-- ---------------------------------------------------------------------------
-- 1. No double bookings
-- ---------------------------------------------------------------------------

-- btree_gist lets one GiST index combine "same staff member" (=) with "time ranges overlap" (&&).
create extension if not exists btree_gist with schema extensions;

-- Two active bookings of the same staff member can never overlap, even if two requests arrive at
-- the same millisecond: the second insert fails with SQLSTATE 23P01 (exclusion_violation).
-- '[)' = end is exclusive, so back-to-back appointments (10:00–11:00 and 11:00–12:00) are allowed.
-- Cancelled bookings free their time.
alter table public.bookings
  add constraint bookings_no_overlap
  exclude using gist (
    staff_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  )
  where (status <> 'cancelled');

-- ---------------------------------------------------------------------------
-- 2. Rate limiting (fixed window per key, e.g. a hashed IP address)
-- ---------------------------------------------------------------------------

-- Lives in the private schema: not reachable through the Data API.
create table private.rate_limit_hits (
  key text not null check (char_length(key) <= 200),
  hit_at timestamptz not null default now()
);

create index rate_limit_hits_key_hit_at_idx on private.rate_limit_hits (key, hit_at);
create index rate_limit_hits_hit_at_idx on private.rate_limit_hits (hit_at);

alter table private.rate_limit_hits enable row level security;
-- No policies: only the security-definer function below touches this table.

-- Records one attempt for `p_key` and returns false if the limit for the window is already used up.
create function public.consume_rate_limit(p_key text, p_max integer, p_window_seconds integer)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  hits integer;
begin
  if p_key is null or p_max < 1 or p_window_seconds < 1 then
    raise exception 'invalid rate limit arguments' using errcode = '22023';
  end if;

  -- Serialize concurrent attempts for the same key so the count cannot be raced.
  perform pg_advisory_xact_lock(hashtextextended(p_key, 0));

  -- Housekeeping: nothing is ever limited for longer than a day.
  delete from private.rate_limit_hits where hit_at < now() - interval '1 day';

  select count(*) into hits
  from private.rate_limit_hits
  where key = p_key and hit_at > now() - make_interval(secs => p_window_seconds);

  if hits >= p_max then
    return false;
  end if;

  insert into private.rate_limit_hits (key) values (p_key);
  return true;
end;
$$;

-- Only the server (secret key) may call it; browsers must not be able to reset or probe limits.
-- Revoked from anon/authenticated too: Supabase may grant them EXECUTE on new functions by default.
revoke execute on function public.consume_rate_limit(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Privileges for the server-side client
-- ---------------------------------------------------------------------------

-- service_role bypasses RLS, but (with automatic API grants turned off) still needs table privileges.
-- It is used only in server code for tasks RLS cannot express: creating a booking for a guest after
-- the server has validated the slot, and showing the confirmation page.
grant usage on schema private to service_role;
grant select on
  public.services, public.staff, public.staff_services, public.working_hours, public.time_off,
  public.profiles
to service_role;
grant select, insert, update on public.bookings to service_role;
grant execute on function public.get_busy_intervals(uuid[], timestamptz, timestamptz) to service_role;
