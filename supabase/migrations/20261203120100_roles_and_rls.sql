-- Roles, privileges and Row Level Security.
--
-- Access model:
--   anon (guest)   read the public catalogue: active services, active staff, working hours
--   customer       same + read own profile and own bookings, edit own full_name
--   demo_admin     read everything an admin can read, write nothing
--   admin          read and write everything
--
-- Booking creation and cancellation by guests/customers will go through server code
-- (validated, rate-limited) in later stages, so no insert/update policy exists for them here.

-- ---------------------------------------------------------------------------
-- Helper functions (in a schema that is NOT exposed through the Data API)
-- ---------------------------------------------------------------------------

create schema if not exists private;

grant usage on schema private to anon, authenticated;

-- security definer: reads profiles without going through profiles' own RLS (avoids recursion).
create function private.app_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = (select auth.uid());
$$;

create function private.is_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(private.app_role() = 'admin', false);
$$;

-- True for admin and the read-only demo admin.
create function private.can_read_admin_data()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(private.app_role() in ('admin', 'demo_admin'), false);
$$;

-- Policies run as the calling role, so it needs EXECUTE. Granted explicitly because the
-- project does not auto-grant API privileges.
revoke execute on function private.app_role(), private.is_admin(), private.can_read_admin_data()
  from public;
grant execute on function private.app_role(), private.is_admin(), private.can_read_admin_data()
  to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Create a profile for every new auth user
-- ---------------------------------------------------------------------------

-- The role is never taken from user-supplied metadata: everyone starts as 'customer'.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(left(trim(new.raw_user_meta_data ->> 'full_name'), 100), ''));
  return new;
end;
$$;

revoke execute on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- Table privileges (what each API role may attempt; RLS then filters rows)
-- ---------------------------------------------------------------------------

revoke all on
  public.profiles, public.services, public.staff, public.staff_services,
  public.working_hours, public.time_off, public.bookings
from anon, authenticated;

grant select on public.services, public.staff, public.staff_services, public.working_hours
  to anon;

grant select on
  public.profiles, public.services, public.staff, public.staff_services,
  public.working_hours, public.time_off, public.bookings
to authenticated;

grant insert, update, delete on
  public.services, public.staff, public.staff_services,
  public.working_hours, public.time_off, public.bookings
to authenticated;

-- Users may only ever change their name — never their role.
grant update (full_name) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security: enabled on every table
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.services enable row level security;
alter table public.staff enable row level security;
alter table public.staff_services enable row level security;
alter table public.working_hours enable row level security;
alter table public.time_off enable row level security;
alter table public.bookings enable row level security;

-- Note: helper calls are wrapped in `(select …)` so Postgres evaluates them once per
-- query instead of once per row.

-- profiles ------------------------------------------------------------------

create policy "Users read own profile; admins read all"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.can_read_admin_data()));

create policy "Users update own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- services ------------------------------------------------------------------

create policy "Anyone reads active services; admins read all"
  on public.services for select to anon, authenticated
  using (is_active or (select private.can_read_admin_data()));

create policy "Admins insert services"
  on public.services for insert to authenticated
  with check ((select private.is_admin()));

create policy "Admins update services"
  on public.services for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Admins delete services"
  on public.services for delete to authenticated
  using ((select private.is_admin()));

-- staff ---------------------------------------------------------------------

create policy "Anyone reads active staff; admins read all"
  on public.staff for select to anon, authenticated
  using (is_active or (select private.can_read_admin_data()));

create policy "Admins insert staff"
  on public.staff for insert to authenticated
  with check ((select private.is_admin()));

create policy "Admins update staff"
  on public.staff for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Admins delete staff"
  on public.staff for delete to authenticated
  using ((select private.is_admin()));

-- staff_services ------------------------------------------------------------

create policy "Anyone reads staff services"
  on public.staff_services for select to anon, authenticated
  using (true);

create policy "Admins insert staff services"
  on public.staff_services for insert to authenticated
  with check ((select private.is_admin()));

create policy "Admins update staff services"
  on public.staff_services for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Admins delete staff services"
  on public.staff_services for delete to authenticated
  using ((select private.is_admin()));

-- working_hours -------------------------------------------------------------

create policy "Anyone reads working hours"
  on public.working_hours for select to anon, authenticated
  using (true);

create policy "Admins insert working hours"
  on public.working_hours for insert to authenticated
  with check ((select private.is_admin()));

create policy "Admins update working hours"
  on public.working_hours for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Admins delete working hours"
  on public.working_hours for delete to authenticated
  using ((select private.is_admin()));

-- time_off (reasons are private, so only admins can read) --------------------

create policy "Admins read time off"
  on public.time_off for select to authenticated
  using ((select private.can_read_admin_data()));

create policy "Admins insert time off"
  on public.time_off for insert to authenticated
  with check ((select private.is_admin()));

create policy "Admins update time off"
  on public.time_off for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Admins delete time off"
  on public.time_off for delete to authenticated
  using ((select private.is_admin()));

-- bookings ------------------------------------------------------------------

create policy "Customers read own bookings; admins read all"
  on public.bookings for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.can_read_admin_data()));

create policy "Admins insert bookings"
  on public.bookings for insert to authenticated
  with check ((select private.is_admin()));

create policy "Admins update bookings"
  on public.bookings for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Admins delete bookings"
  on public.bookings for delete to authenticated
  using ((select private.is_admin()));
