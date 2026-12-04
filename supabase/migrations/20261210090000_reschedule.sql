-- Rescheduling: a customer moves their own booking to another free time.
--
-- When the free times for a move are calculated, the booking being moved must not count as busy —
-- otherwise "15 minutes later" would clash with itself. get_busy_intervals gets an optional
-- booking id to leave out. It still returns time ranges only, so leaving one out reveals nothing
-- personal (and booking ids are random UUIDs known only to their owner).
--
-- The guarantee against double bookings does not change: the move is one UPDATE, and the
-- exclusion constraint `bookings_no_overlap` rejects it if the new time is taken.

drop function public.get_busy_intervals(uuid[], timestamptz, timestamptz);

create function public.get_busy_intervals(
  p_staff_ids uuid[],
  p_from timestamptz,
  p_to timestamptz,
  p_exclude_booking_id uuid default null
)
returns table (staff_id uuid, starts_at timestamptz, ends_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_from is null or p_to is null or p_to <= p_from then
    raise exception 'p_to must be after p_from' using errcode = '22023';
  end if;
  if p_to - p_from > interval '31 days' then
    raise exception 'window must not exceed 31 days' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_staff_ids), 0) > 50 then
    raise exception 'too many staff ids' using errcode = '22023';
  end if;

  return query
    select b.staff_id, b.starts_at, b.ends_at
    from public.bookings b
    where b.staff_id = any (p_staff_ids)
      and b.status <> 'cancelled'
      and b.starts_at < p_to
      and b.ends_at > p_from
      and b.id is distinct from p_exclude_booking_id
    union all
    select t.staff_id, t.starts_at, t.ends_at
    from public.time_off t
    where t.staff_id = any (p_staff_ids)
      and t.starts_at < p_to
      and t.ends_at > p_from;
end;
$$;

comment on function public.get_busy_intervals(uuid[], timestamptz, timestamptz, uuid) is
  'Time ranges when staff are unavailable (active bookings + time off), optionally ignoring one booking. No personal data.';

revoke execute on function public.get_busy_intervals(uuid[], timestamptz, timestamptz, uuid)
  from public;
grant execute on function public.get_busy_intervals(uuid[], timestamptz, timestamptz, uuid)
  to anon, authenticated, service_role;

-- How many times a booking was moved (shown to the admin; customers are limited, see bookingRules).
alter table public.bookings add column reschedule_count smallint not null default 0
  check (reschedule_count >= 0);
