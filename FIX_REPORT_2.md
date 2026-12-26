# Fix report: `.tone` crash and `staff_notifications` 403

## Root causes

Both come from one thing: the signed-in (`authenticated`) role has no `SELECT` grant on the chat tables.
Migration 0007 created the security policies but relied on Supabase granting new tables automatically.

**403.** Row Level Security only hides rows; it does not return 403. A 403 means the table privilege is missing.
The policy (`recipient_id = auth.uid()`) and the frontend's user id were already correct.

**`.tone` crash.** On `/admin/chats`, `STATUS[c.status].tone` was the only `.tone` property read that could throw.
The same missing grant affects `conversations`. Realtime then sends each change event with an **empty record** and
`401: Unauthorized`. The inbox added that `{}` as a conversation, `c.status` was `undefined`, and rendering crashed.
The first query had also failed silently, so the inbox just looked empty.

This was reproduced with the old code against a stand-in server: same `TypeError`. That your project is missing
the grant on `conversations` is inferred; step 1 below confirms it.

## Manual Supabase steps (project `znepiyqjkxfftcxqqqyr`)

1. Optional, to see the current state in the SQL editor:
   ```sql
   select t, has_table_privilege('authenticated', 'public.' || t, 'select') as can_select
     from unnest(array['staff_notifications','conversations','conversation_messages']) t;
   select policyname, cmd, qual from pg_policies where tablename = 'staff_notifications';
   ```
2. Run the SQL below (also in `supabase/migrations/0011_chat_read_grants.sql`).
3. Deploy the updated code, then reload the admin panel.

## Migration

```sql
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
```

Two things it changes beyond adding grants:
- It **replaces every policy on `staff_notifications`** with the two shown. If you added your own by hand, they go.
- Deactivated staff can no longer read their old notifications (previews can contain customer messages).

Row Level Security stays on. No insert or delete access is granted; the only writable column is `read_at`.

## Worth checking

Your project does not seem to grant new tables automatically, so other pages that read as the signed-in user may
be affected. They are outside these two errors and were not changed:

```sql
select has_table_privilege('authenticated','public.profiles','select') as profile_read,   -- account, checkout prefill
       has_table_privilege('authenticated','public.reviews','insert')  as review_submit;  -- writing a review
```
If either is `false`, send me the result.

## Files changed

| File | Change |
|---|---|
| `supabase/migrations/0011_chat_read_grants.sql` | New: grants and notification policies |
| `src/lib/chat/status.ts` | New: typed status labels, with a fallback for unknown values |
| `src/lib/chat/realtime.ts` | New: rejects empty or denied Realtime events |
| `src/components/admin/chat/chats-client.tsx` | Uses both; shows message load errors |
| `src/components/admin/chat/notifications-bell.tsx` | Validates events; error message with Retry |
| `src/app/admin/(panel)/chats/page.tsx` | Shows an error when conversations fail to load |
| `scripts/test-chat-realtime.ts`, `package.json` | New test: `npm run test:realtime` |
| `supabase/tests/20_chat_read_access.sql` | New isolation test (local Postgres only) |

## Verification

- TypeScript: passes. `npm run build`: passes (Google Fonts supplied locally; the test machine cannot download them).
- Tests: realtime guards and chat classifier pass; the 83 database checks pass.
- Local Postgres without automatic grants: error reproduced; 0011 applies twice cleanly; owner and staff see only
  their own notifications; deactivated staff, customers and anonymous visitors see none; nobody can change another
  user's row, insert or delete.
- Browser, against a stand-in for Supabase: old code crashes; new code does not, with grants missing (error shown)
  or present (empty state shown).
- Not run against your Supabase project or Vercel.
