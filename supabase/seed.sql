-- Demo data for "Aurora Studio" — a FICTIONAL salon used for a portfolio demo.
-- Fixed UUIDs keep the data stable, so a nightly demo reset can restore it exactly.
-- Safe to run more than once.

-- Services ------------------------------------------------------------------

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
   'Brow mapping, wax and tint.', 30, 1800)
on conflict (id) do nothing;

-- Staff (fictional people) --------------------------------------------------

insert into public.staff (id, name, bio) values
  ('00000000-0000-4000-8000-000000000201', 'Olivia Hart',
   'Senior stylist and colourist. Loves soft, natural tones.'),
  ('00000000-0000-4000-8000-000000000202', 'Marco Silva',
   'Barber and stylist. Sharp fades and classic cuts.'),
  ('00000000-0000-4000-8000-000000000203', 'Sofia Kim',
   'Nail and brow artist with an eye for detail.')
on conflict (id) do nothing;

-- Who does what -------------------------------------------------------------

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
  ('00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000106')
on conflict do nothing;

-- Weekly working hours (salon local time; 1 = Monday … 7 = Sunday) -----------
-- Two rows on the same day = a break in between.

insert into public.working_hours (staff_id, weekday, start_time, end_time)
select '00000000-0000-4000-8000-000000000201'::uuid, d, t.start_time, t.end_time
from generate_series(1, 5) as d -- Olivia: Mon–Fri, lunch 13:00–14:00
cross join (values ('09:00'::time, '13:00'::time), ('14:00'::time, '18:00'::time))
  as t (start_time, end_time)
on conflict do nothing;

insert into public.working_hours (staff_id, weekday, start_time, end_time)
select '00000000-0000-4000-8000-000000000202'::uuid, d, t.start_time, t.end_time
from generate_series(2, 6) as d -- Marco: Tue–Sat, break 14:00–15:00
cross join (values ('10:00'::time, '14:00'::time), ('15:00'::time, '19:00'::time))
  as t (start_time, end_time)
on conflict do nothing;

insert into public.working_hours (staff_id, weekday, start_time, end_time)
select '00000000-0000-4000-8000-000000000203'::uuid, d, '09:00'::time, '15:00'::time
from unnest(array[1, 3, 4, 5, 6]) as d -- Sofia: Mon, Wed–Sat, short day without a break
on conflict do nothing;
