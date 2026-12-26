-- Run on a FRESH plain local Postgres (stub + migrations, see README.md). Never against Supabase.
-- Proves: each user reads only their own notifications; anon and deactivated staff read nothing.
\set ON_ERROR_STOP 1
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000e001', 'n-owner@x.test'),
  ('00000000-0000-0000-0000-00000000e002', 'n-staff@x.test'),
  ('00000000-0000-0000-0000-00000000e003', 'n-off@x.test'),
  ('00000000-0000-0000-0000-00000000e004', 'n-customer@x.test');
insert into public.user_roles (user_id, role, extra_permissions, is_active) values
  ('00000000-0000-0000-0000-00000000e001', 'owner', '{}', true),
  ('00000000-0000-0000-0000-00000000e002', 'staff', '{reply_to_chats}', true),
  ('00000000-0000-0000-0000-00000000e003', 'staff', '{reply_to_chats}', false);
insert into public.staff_notifications (recipient_id, type, title)
  select id, 'assigned', email from auth.users where email like 'n-%';

create function pg_temp.expect(who text, label text, want int) returns void language plpgsql as $$
declare n int; other int;
begin
  perform set_config('request.jwt.claim.sub', who, true);
  select count(*), count(*) filter (where recipient_id::text <> who) into n, other from public.staff_notifications;
  if n <> want or other <> 0 then raise exception 'FAIL %: saw % rows (% not theirs)', label, n, other; end if;
  raise notice 'PASS %', label;
end $$;

set local role authenticated;
select pg_temp.expect('00000000-0000-0000-0000-00000000e001', 'owner reads only own', 1);
select pg_temp.expect('00000000-0000-0000-0000-00000000e002', 'staff reads only own', 1);
select pg_temp.expect('00000000-0000-0000-0000-00000000e003', 'deactivated staff reads nothing', 0);
select pg_temp.expect('00000000-0000-0000-0000-00000000e004', 'customer reads nothing', 0);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e002', true);
do $$
declare n int;
begin
  update public.staff_notifications set read_at = now() where recipient_id <> auth.uid();
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL changed someone else''s notification'; end if;
  raise notice 'PASS cannot mark another user''s notification';
  update public.staff_notifications set read_at = now() where recipient_id = auth.uid();
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL could not mark own notification'; end if;
  raise notice 'PASS marks own notification read';
  begin
    update public.staff_notifications set title = 'x' where recipient_id = auth.uid();
    raise exception 'FAIL title is writable';
  exception when insufficient_privilege then raise notice 'PASS only read_at is writable';
  end;
  begin
    insert into public.staff_notifications (recipient_id, type, title) values (auth.uid(), 'assigned', 'x');
    raise exception 'FAIL insert allowed';
  exception when insufficient_privilege then raise notice 'PASS insert denied';
  end;
  begin
    delete from public.staff_notifications;
    raise exception 'FAIL delete allowed';
  exception when insufficient_privilege then raise notice 'PASS delete denied';
  end;
end $$;

set local role anon;
do $$
begin
  perform 1 from public.staff_notifications;
  raise exception 'FAIL anon can query notifications';
exception when insufficient_privilege then raise notice 'PASS anon denied';
end $$;
rollback;
