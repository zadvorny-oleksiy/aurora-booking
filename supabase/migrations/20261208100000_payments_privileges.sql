-- Supabase's default privileges gave the API roles extra rights on the new payments table
-- (locally even SELECT/INSERT for anon; in the cloud TRUNCATE, TRIGGER, REFERENCES). RLS already
-- blocks the rows, but privileges should say the same thing: start from nothing, grant what is used.

revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;

revoke all on public.payments from service_role;
grant select, insert, update on public.payments to service_role;
