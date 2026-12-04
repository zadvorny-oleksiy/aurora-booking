-- Two languages (English and Ukrainian).
--
-- 1. Services and staff get optional Ukrainian texts. Empty = the Ukrainian site shows the English
--    text. Names of people are not translated.
-- 2. Every booking remembers the language it was made in, so emails, reminders and Telegram messages
--    about it are sent in that language.
-- 3. The demo reset fills in the Ukrainian texts, and makes every third sample booking Ukrainian.

alter table public.services
  add column name_uk text check (char_length(name_uk) between 1 and 100),
  add column description_uk text check (char_length(description_uk) <= 1000);

alter table public.staff
  add column bio_uk text check (char_length(bio_uk) <= 1000);

alter table public.bookings
  add column locale text not null default 'en' check (locale in ('en', 'uk'));

comment on column public.services.name_uk is 'Ukrainian name (null = use name).';
comment on column public.services.description_uk is 'Ukrainian description (null = use description).';
comment on column public.staff.bio_uk is 'Ukrainian bio (null = use bio).';
comment on column public.bookings.locale is 'Language of emails and messages about this booking.';

create or replace function private.reset_demo_data(p_time_zone text default 'Europe/Kyiv')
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
  n integer := 0;
  wh record;
  t time;
  roll integer;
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

  insert into public.services (id, name, description, name_uk, description_uk, duration_min, price_cents) values
    ('00000000-0000-4000-8000-000000000101', 'Women''s haircut',
     'Consultation, wash, precision cut and finish.',
     'Жіноча стрижка', 'Консультація, миття, точна стрижка та укладка.', 60, 4500),
    ('00000000-0000-4000-8000-000000000102', 'Men''s haircut',
     'Classic or modern cut with a hot-towel finish.',
     'Чоловіча стрижка', 'Класична або сучасна стрижка з гарячим рушником наприкінці.', 30, 2500),
    ('00000000-0000-4000-8000-000000000103', 'Hair colouring',
     'Single-process colour or root touch-up, includes toner and blow-dry.',
     'Фарбування волосся', 'Фарбування в один тон або коренів, з тонуванням і укладкою феном.', 120, 9000),
    ('00000000-0000-4000-8000-000000000104', 'Blow-dry & styling',
     'Wash and blow-dry for an event or everyday volume.',
     'Укладка феном', 'Миття та укладка для події або щоденного об''єму.', 45, 3000),
    ('00000000-0000-4000-8000-000000000105', 'Manicure',
     'Nail shaping, cuticle care and polish of your choice.',
     'Манікюр', 'Форма нігтів, догляд за кутикулою та покриття на ваш вибір.', 60, 3000),
    ('00000000-0000-4000-8000-000000000106', 'Brow shaping',
     'Brow mapping, wax and tint.',
     'Корекція брів', 'Розмітка, корекція воском і фарбування брів.', 30, 1800);

  -- Fictional people.
  insert into public.staff (id, name, bio, bio_uk) values
    ('00000000-0000-4000-8000-000000000201', 'Olivia Hart',
     'Senior stylist and colourist. Loves soft, natural tones.',
     'Старша стилістка й колористка. Любить м''які природні відтінки.'),
    ('00000000-0000-4000-8000-000000000202', 'Marco Silva',
     'Barber and stylist. Sharp fades and classic cuts.',
     'Барбер і стиліст. Чіткі фейди та класичні стрижки.'),
    ('00000000-0000-4000-8000-000000000203', 'Sofia Kim',
     'Nail and brow artist with an eye for detail.',
     'Майстриня манікюру та брів, уважна до деталей.');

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

  -- Sample bookings from 8 weeks ago to 2 weeks ahead, so the analytics page has history to show.
  -- Each working interval is filled back to back with the specialist's services; a deterministic
  -- "dice roll" (a hash, so every reset gives the same calendar for the same day) keeps a slot free
  -- or books it. The past is busier (~65%) than the future (~35%), so visitors still find free times.
  for d in -56..13 loop
    for wh in
      select h.staff_id, h.start_time, h.end_time
      from public.working_hours h
      where h.weekday = extract(isodow from today + d)
      order by h.staff_id, h.start_time
    loop
      t := wh.start_time;
      loop
        select s.id, s.duration_min into svc
        from public.staff_services ss
        join public.services s on s.id = ss.service_id
        where ss.staff_id = wh.staff_id
        order by s.id
        offset (n % (select count(*) from public.staff_services x where x.staff_id = wh.staff_id))
        limit 1;
        exit when t + make_interval(mins => svc.duration_min) > wh.end_time;

        starts := ((today + d)::timestamp + t) at time zone p_time_zone;
        roll := abs(hashtext((today + d)::text || wh.staff_id::text || t::text)) % 100;

        if roll < (case when d < 0 then 65 else 35 end)
          and starts > now() - interval '60 days'
          and not exists (
            select 1 from public.time_off o
            where o.staff_id = wh.staff_id
              and o.starts_at < starts + make_interval(mins => svc.duration_min)
              and o.ends_at > starts
          )
        then
          booking_status := case
            when starts >= now() then 'confirmed'::public.booking_status
            when n % 100 < 7 then 'cancelled'::public.booking_status
            when n % 100 < 11 then 'no_show'::public.booking_status
            else 'completed'::public.booking_status
          end;

          insert into public.bookings (
            service_id, staff_id, customer_name, customer_email, customer_phone,
            starts_at, ends_at, status, cancelled_at, locale
          ) values (
            svc.id, wh.staff_id,
            customers[(n % array_length(customers, 1)) + 1],
            'demo.customer' || (n % array_length(customers, 1)) + 1 || '@example.com',
            '+380 44 555 01' || lpad(((n % 90) + 10)::text, 2, '0'),
            starts, starts + make_interval(mins => svc.duration_min),
            booking_status,
            case when booking_status = 'cancelled' then starts - interval '1 day' end,
            case when n % 3 = 0 then 'uk' else 'en' end
          );
        end if;

        n := n + 1;
        -- Now and then a 15-minute gap, like a real day.
        t := t + make_interval(mins => svc.duration_min + case when roll % 4 = 0 then 15 else 0 end);
      end loop;
    end loop;
  end loop;
end;
$$;

revoke execute on function private.reset_demo_data(text) from public, anon, authenticated;

-- Fill in the Ukrainian texts of the demo catalogue now (the nightly reset would do it too).
update public.services s
set name_uk = v.name_uk, description_uk = v.description_uk
from (values
  ('00000000-0000-4000-8000-000000000101'::uuid, 'Жіноча стрижка',
   'Консультація, миття, точна стрижка та укладка.'),
  ('00000000-0000-4000-8000-000000000102'::uuid, 'Чоловіча стрижка',
   'Класична або сучасна стрижка з гарячим рушником наприкінці.'),
  ('00000000-0000-4000-8000-000000000103'::uuid, 'Фарбування волосся',
   'Фарбування в один тон або коренів, з тонуванням і укладкою феном.'),
  ('00000000-0000-4000-8000-000000000104'::uuid, 'Укладка феном',
   'Миття та укладка для події або щоденного об''єму.'),
  ('00000000-0000-4000-8000-000000000105'::uuid, 'Манікюр',
   'Форма нігтів, догляд за кутикулою та покриття на ваш вибір.'),
  ('00000000-0000-4000-8000-000000000106'::uuid, 'Корекція брів',
   'Розмітка, корекція воском і фарбування брів.')
) as v (id, name_uk, description_uk)
where s.id = v.id;

update public.staff st
set bio_uk = v.bio_uk
from (values
  ('00000000-0000-4000-8000-000000000201'::uuid,
   'Старша стилістка й колористка. Любить м''які природні відтінки.'),
  ('00000000-0000-4000-8000-000000000202'::uuid,
   'Барбер і стиліст. Чіткі фейди та класичні стрижки.'),
  ('00000000-0000-4000-8000-000000000203'::uuid,
   'Майстриня манікюру та брів, уважна до деталей.')
) as v (id, bio_uk)
where st.id = v.id;
