-- Push notification tokens of the mobile app (Expo push tokens), one row per device.

create table public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  token text not null unique
    check (token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,}\]$'),
  platform text not null check (platform in ('ios', 'android')),
  -- Language of the notifications on this device.
  locale text not null default 'en' check (locale in ('en', 'uk')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

comment on table public.push_tokens is
  'Expo push tokens of signed-in app users. A device belongs to whoever signed in on it last.';

create index push_tokens_user_id_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;

revoke all on public.push_tokens from anon, authenticated, service_role;
-- Customers manage only their own devices; the server (reminders) reads all of them.
grant select, delete on public.push_tokens to authenticated;
grant select, insert, update, delete on public.push_tokens to service_role;

create policy "push_tokens: read own"
  on public.push_tokens for select to authenticated
  using (user_id = (select auth.uid()));

create policy "push_tokens: delete own"
  on public.push_tokens for delete to authenticated
  using (user_id = (select auth.uid()));

-- Registering goes through this function instead of INSERT/UPDATE privileges: when another account
-- signs in on the same phone, the token must move to the new account, which a row-level policy
-- cannot allow without letting anyone take over anyone's token by guessing it.
create function public.register_push_token(p_token text, p_platform text, p_locale text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  insert into public.push_tokens (user_id, token, platform, locale)
  values (v_user, p_token, p_platform, p_locale)
  on conflict (token) do update
    set user_id = excluded.user_id,
        platform = excluded.platform,
        locale = excluded.locale,
        last_seen_at = now();

  -- A user keeps at most 10 devices: the least recently seen ones go first.
  delete from public.push_tokens
  where id in (
    select id from public.push_tokens
    where user_id = v_user
    order by last_seen_at desc
    offset 10
  );
end;
$$;

revoke all on function public.register_push_token(text, text, text) from public, anon;
grant execute on function public.register_push_token(text, text, text) to authenticated;
