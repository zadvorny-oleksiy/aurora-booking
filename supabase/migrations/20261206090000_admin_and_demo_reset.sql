-- Stage 5: admin panel helpers and the nightly demo reset.

-- ---------------------------------------------------------------------------
-- 1. Atomic "replace all" operations for the admin forms
-- ---------------------------------------------------------------------------
-- Both run as the CALLER (security invoker), so Row Level Security still decides: only an admin
-- can change anything, a demo admin gets "permission denied". They exist so that "delete the old
-- rows, insert the new ones" happens in one transaction instead of two separate API calls.

create function public.admin_set_working_hours(p_staff_id uuid, p_hours jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'only admins can change working hours' using errcode = '42501';
  end if;

  delete from public.working_hours where staff_id = p_staff_id;

  insert into public.working_hours (staff_id, weekday, start_time, end_time)
  select p_staff_id, (h ->> 'weekday')::smallint, (h ->> 'start_time')::time, (h ->> 'end_time')::time
  from jsonb_array_elements(coalesce(p_hours, '[]'::jsonb)) as h;

  -- Rows of the same day must not overlap (the gap between them is a break).
  if exists (
    select 1
    from public.working_hours a
    join public.working_hours b
      on a.staff_id = b.staff_id and a.weekday = b.weekday and a.id <> b.id
    where a.staff_id = p_staff_id
      and a.start_time < b.end_time
      and b.start_time < a.end_time
  ) then
    raise exception 'working hours of the same day overlap' using errcode = '23514';
  end if;
end;
$$;

create function public.admin_set_staff_services(p_staff_id uuid, p_service_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'only admins can change staff services' using errcode = '42501';
  end if;

  delete from public.staff_services where staff_id = p_staff_id;
  insert into public.staff_services (staff_id, service_id)
  select p_staff_id, unnest(coalesce(p_service_ids, '{}'));
end;
$$;

revoke execute on function public.admin_set_working_hours(uuid, jsonb),
  public.admin_set_staff_services(uuid, uuid[])
  from public, anon;
grant execute on function public.admin_set_working_hours(uuid, jsonb),
  public.admin_set_staff_services(uuid, uuid[])
  to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Demo data and the nightly reset
-- ---------------------------------------------------------------------------
-- Restores the fictional salon to its initial state and fills the calendar with sample bookings
-- around today (past week: completed / no-show / cancelled; coming week: confirmed), so the admin
-- panel never looks empty. Visitors' test bookings are removed. User accounts are kept.

create function private.reset_demo_data(p_time_zone text default 'Europe/Kyiv')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone p_time_zone)::date;
  customers text[] := array[
    'Emma Novak', 'Liam Petrenko', 'Mia Kowalska', 'Noah Bauer', 'Ava Moreau',
    'Lucas Rossi', 'Chloe Martin', 'Ethan Weber', 'Zoe Laurent', 'Leo Fischer'
  ];
  d integer;
  n integer := 0;
  wh record;
  svc record;
  starts timestamptz;
  booking_status public.booking_status;
begin
  delete from public.bookings;
  delete from public.time_off;
  delete from public.working_hours;
  delete from public.staff_services;
  delete from public.staff;
  delete from public.services;
  delete from private.rate_limit_hits;

  insert into public.services (id, name, description, duration_min, price_cents) values
    ('00000000-0000-4000-8000-000000000101', 'Women''s haircut',
     'Consultation, wash, precision cut and finish.', 60, 4500),
    ('00000000-0000-4000-8000-000000000102', 'Men''s haircut',
     'Classic or modern cut with a hot-towel finish.', 30, 2500),
    ('00000000-0000-4000-8000-000000000103', 'Hair colouring',
     'Single-process colour or root touch-up, includes toner and blow-dry.', 120, 9000),
    ('00000000-0000-4000-8000-000000000104', 'Blow-dry & styling',
     'Wash and blow-dry for an event or everyday volume.', 45, 3000),
    ('00000000-0000-4000-8000-000000000105', 'Manicure',
     'Nail shaping, cuticle care and polish of your choice.', 60, 3000),
    ('00000000-0000-4000-8000-000000000106', 'Brow shaping',
     'Brow mapping, wax and tint.', 30, 1800);

  -- Fictional people.
  insert into public.staff (id, name, bio) values
    ('00000000-0000-4000-8000-000000000201', 'Olivia Hart',
     'Senior stylist and colourist. Loves soft, natural tones.'),
    ('00000000-0000-4000-8000-000000000202', 'Marco Silva',
     'Barber and stylist. Sharp fades and classic cuts.'),
    ('00000000-0000-4000-8000-000000000203', 'Sofia Kim',
     'Nail and brow artist with an eye for detail.');

  insert into public.staff_services (staff_id, service_id) values
    -- Olivia: women's haircut, colouring, styling
    ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000101'),
    ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000103'),
    ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000104'),
    -- Marco: women's and men's haircuts, styling
    ('00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000101'),
    ('00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000102'),
    ('00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000104'),
    -- Sofia: manicure, brows
    ('00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000105'),
    ('00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000106');

  -- Weekly hours in salon local time (1 = Monday … 7 = Sunday); two rows a day = a break.
  insert into public.working_hours (staff_id, weekday, start_time, end_time)
  select '00000000-0000-4000-8000-000000000201'::uuid, wd, t.s, t.e
  from generate_series(1, 5) as wd -- Olivia: Mon–Fri, lunch 13:00–14:00
  cross join (values ('09:00'::time, '13:00'::time), ('14:00'::time, '18:00'::time)) as t (s, e);

  insert into public.working_hours (staff_id, weekday, start_time, end_time)
  select '00000000-0000-4000-8000-000000000202'::uuid, wd, t.s, t.e
  from generate_series(2, 6) as wd -- Marco: Tue–Sat, break 14:00–15:00
  cross join (values ('10:00'::time, '14:00'::time), ('15:00'::time, '19:00'::time)) as t (s, e);

  insert into public.working_hours (staff_id, weekday, start_time, end_time)
  select '00000000-0000-4000-8000-000000000203'::uuid, wd, '09:00'::time, '15:00'::time
  from unnest(array[1, 3, 4, 5, 6]) as wd; -- Sofia: Mon, Wed–Sat, no break

  -- Sofia is on holiday for one day next week.
  insert into public.time_off (staff_id, starts_at, ends_at, reason)
  values (
    '00000000-0000-4000-8000-000000000203',
    ((today + 9)::timestamp) at time zone p_time_zone,
    ((today + 10)::timestamp) at time zone p_time_zone,
    'Holiday'
  );

  -- Sample bookings: one per working interval, an hour after it opens, from 7 days ago to 6 days ahead.
  for d in -7..6 loop
    for wh in
      select h.staff_id, h.start_time
      from public.working_hours h
      where h.weekday = extract(isodow from today + d)
      order by h.staff_id, h.start_time
    loop
      starts := ((today + d)::timestamp + wh.start_time + interval '60 minutes') at time zone p_time_zone;
      continue when exists (
        select 1 from public.time_off t
        where t.staff_id = wh.staff_id and t.starts_at < starts + interval '2 hours' and t.ends_at > starts
      );

      select s.id, s.duration_min into svc
      from public.staff_services ss
      join public.services s on s.id = ss.service_id
      where ss.staff_id = wh.staff_id
      order by s.id
      offset (n % (select count(*) from public.staff_services x where x.staff_id = wh.staff_id))
      limit 1;

      booking_status := case
        when starts >= now() then 'confirmed'
        when n % 7 = 3 then 'cancelled'
        when n % 7 = 5 then 'no_show'
        else 'completed'
      end;

      insert into public.bookings (
        service_id, staff_id, customer_name, customer_email, customer_phone,
        starts_at, ends_at, status, cancelled_at
      ) values (
        svc.id, wh.staff_id,
        customers[(n % array_length(customers, 1)) + 1],
        'demo.customer' || (n % array_length(customers, 1)) + 1 || '@example.com',
        '+380 44 555 01' || lpad(((n % 90) + 10)::text, 2, '0'),
        starts, starts + make_interval(mins => svc.duration_min),
        booking_status,
        case when booking_status = 'cancelled' then starts - interval '1 day' end
      );
      n := n + 1;
    end loop;
  end loop;
end;
$$;

revoke execute on function private.reset_demo_data(text) from public, anon, authenticated;

-- Every night at 03:00 UTC. pg_cron runs jobs as the database owner.
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;

select cron.schedule('reset-demo-data', '0 3 * * *', $$select private.reset_demo_data();$$);
