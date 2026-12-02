-- Initial schema for the booking service.
--
-- Time conventions:
--   * Moments in time (bookings, time off) are `timestamptz` — stored in UTC by Postgres.
--   * Recurring working hours are wall-clock `time` values in the salon's time zone
--     (SALON_TIMEZONE). They are converted to UTC moments by the slot calculator, which
--     makes them correct across daylight-saving changes.

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type public.user_role as enum ('customer', 'admin', 'demo_admin');

create type public.booking_status as enum ('confirmed', 'completed', 'cancelled', 'no_show');

-- ---------------------------------------------------------------------------
-- Profiles: one row per auth user, holds the app role
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (char_length(full_name) <= 100),
  role public.user_role not null default 'customer',
  created_at timestamptz not null default now()
);

comment on table public.profiles is 'App-level user data. Role changes are made only by the database owner (SQL), never through the API.';

-- ---------------------------------------------------------------------------
-- Catalogue: services and staff
-- ---------------------------------------------------------------------------

create table public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  description text check (char_length(description) <= 1000),
  duration_min integer not null check (duration_min between 5 and 480),
  -- Integer minor units (cents) avoid floating-point rounding errors.
  price_cents integer not null check (price_cents >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.staff (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  bio text check (char_length(bio) <= 1000),
  photo_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Which staff member can perform which service.
create table public.staff_services (
  staff_id uuid not null references public.staff (id) on delete cascade,
  service_id uuid not null references public.services (id) on delete cascade,
  primary key (staff_id, service_id)
);

create index staff_services_service_id_idx on public.staff_services (service_id);

-- ---------------------------------------------------------------------------
-- Schedule
-- ---------------------------------------------------------------------------

-- Weekly working hours. Several rows per weekday are allowed: the gap between
-- them is a break (e.g. 09:00–13:00 and 14:00–18:00 means lunch 13:00–14:00).
create table public.working_hours (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff (id) on delete cascade,
  -- ISO weekday: 1 = Monday … 7 = Sunday (matches Postgres `extract(isodow …)`).
  weekday smallint not null check (weekday between 1 and 7),
  start_time time not null,
  end_time time not null,
  check (end_time > start_time),
  unique (staff_id, weekday, start_time)
);

-- One-off absences: days off, vacations, sick leave.
create table public.time_off (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text check (char_length(reason) <= 200),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create index time_off_staff_id_starts_at_idx on public.time_off (staff_id, starts_at);

-- ---------------------------------------------------------------------------
-- Bookings
-- ---------------------------------------------------------------------------

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services (id) on delete restrict,
  staff_id uuid not null references public.staff (id) on delete restrict,
  -- Null for guest bookings.
  customer_id uuid references public.profiles (id) on delete set null,
  customer_name text not null check (char_length(customer_name) between 1 and 100),
  customer_email text not null check (char_length(customer_email) between 3 and 254),
  customer_phone text not null check (char_length(customer_phone) between 5 and 30),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.booking_status not null default 'confirmed',
  -- Only a hash of the cancellation token is stored; the token itself is sent by email.
  cancel_token_hash text unique,
  cancel_token_expires_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create index bookings_staff_id_starts_at_idx on public.bookings (staff_id, starts_at);
create index bookings_customer_id_idx on public.bookings (customer_id);
create index bookings_service_id_idx on public.bookings (service_id);
