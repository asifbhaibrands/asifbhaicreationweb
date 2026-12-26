-- 0011: let signed-in users read the chat tables that the browser queries directly
--
-- 0007 created RLS policies but relied on Supabase's default privileges for the underlying GRANT. Where new
-- tables are not granted automatically, the browser gets 403 "permission denied for table ..." and Realtime
-- delivers change events with an EMPTY record and "401: Unauthorized".
--
-- A GRANT only allows the attempt; Row Level Security (kept enabled) still decides which rows are visible.
-- Safe to run more than once.

grant usage on schema public to authenticated;

-- ------------------------------------------------------------------ staff_notifications
alter table public.staff_notifications enable row level security;

-- start from nothing, then grant exactly what the notification bell does: read, and set read_at
revoke all on public.staff_notifications from anon, authenticated;
grant select on public.staff_notifications to authenticated;
grant update (read_at) on public.staff_notifications to authenticated;

-- Policies are OR-ed together, so any extra permissive one could expose other people's rows.
-- Drop whatever is on this table and recreate the two that should exist.
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'staff_notifications' loop
    execute format('drop policy %I on public.staff_notifications', p.policyname);
  end loop;
end $$;

-- own rows only, and only while the account is still an active owner/staff member
create policy staff_notifications_select on public.staff_notifications for select to authenticated
  using (recipient_id = auth.uid() and public.is_staff());
create policy staff_notifications_update on public.staff_notifications for update to authenticated
  using (recipient_id = auth.uid() and public.is_staff())
  with check (recipient_id = auth.uid() and public.is_staff());

grant execute on function public.is_staff() to authenticated;

-- ------------------------------------------------------------------ chat inbox (existing policies unchanged)
grant select on public.conversations, public.conversation_messages to authenticated;
grant execute on function public.can_access_conversation(uuid) to authenticated;
grant execute on function public.mark_conversation_read(uuid, text) to authenticated;
