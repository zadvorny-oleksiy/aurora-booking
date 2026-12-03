-- Busy time ranges for the public availability calendar.
--
-- Guests cannot read `bookings` or `time_off` (names, emails, phone numbers, absence reasons).
-- To show free slots, the app only needs to know WHEN staff members are busy, so this function
-- returns time ranges and nothing else. It runs as its owner (security definer) to see past RLS,
-- and limits the window so it cannot be used to scrape the whole history in one call.

create function public.get_busy_intervals(
  p_staff_ids uuid[],
  p_from timestamptz,
  p_to timestamptz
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
    union all
    select t.staff_id, t.starts_at, t.ends_at
    from public.time_off t
    where t.staff_id = any (p_staff_ids)
      and t.starts_at < p_to
      and t.ends_at > p_from;
end;
$$;

comment on function public.get_busy_intervals(uuid[], timestamptz, timestamptz) is
  'Time ranges when staff are unavailable (active bookings + time off). No personal data.';

-- Functions are executable by PUBLIC by default; grant only to the API roles.
revoke execute on function public.get_busy_intervals(uuid[], timestamptz, timestamptz) from public;
grant execute on function public.get_busy_intervals(uuid[], timestamptz, timestamptz)
  to anon, authenticated;
