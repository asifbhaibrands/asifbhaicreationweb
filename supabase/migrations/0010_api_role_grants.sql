-- 0010: explicit table privileges
--
-- Earlier migrations rely on Supabase's default privileges. Projects that do not grant new tables to the API
-- roles automatically fail with "permission denied for table ...". These grants are safe to run repeatedly.
--
-- service_role is the server-only key and already bypasses RLS by design. No new write access is given to
-- anon or authenticated, and no RLS policy changes.

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- Public pages (footer, contact) read the business settings, including the boutique location.
grant select on public.business_settings to anon, authenticated;
