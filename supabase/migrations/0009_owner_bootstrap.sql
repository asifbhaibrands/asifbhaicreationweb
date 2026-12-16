-- 0009: owner bootstrap helper
--
-- There is deliberately NO public sign-up path to the admin area. The first owner is created by YOU, once:
--   1. Create the auth user (Supabase Dashboard > Authentication > Users > Add user, or `npm run create-owner`).
--   2. Run  select public.bootstrap_owner('owner@example.com');  in the Supabase SQL editor
--      (the SQL editor runs as the database owner and may call it).
--
-- The function only works while NO owner exists. EXECUTE is revoked from anon/authenticated (browser roles)
-- and granted only to the service role, so it cannot be called from the browser.

create or replace function public.bootstrap_owner(p_email text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  if exists (select 1 from public.user_roles where role = 'owner') then
    raise exception 'An owner already exists';
  end if;
  select id into v_user from auth.users where lower(email) = lower(p_email) and coalesce(is_anonymous, false) = false;
  if v_user is null then
    raise exception 'No auth user with email % - create the user first', p_email;
  end if;
  insert into public.user_roles (user_id, role, is_active) values (v_user, 'owner', true);
  -- owners are not customers
  delete from public.customers where user_id = v_user and not exists (select 1 from public.orders o where o.customer_id = customers.id);
  return v_user;
end;
$$;
revoke all on function public.bootstrap_owner(text) from public, anon, authenticated;
grant execute on function public.bootstrap_owner(text) to service_role;
