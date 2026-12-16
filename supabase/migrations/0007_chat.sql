-- 0007: AI chatbot + live support (conversations, messages, assignments, events, settings, knowledge, notifications)
--
-- Identity model: every storefront visitor who opens the chat gets a Supabase auth identity.
-- Guests use Supabase *anonymous sign-ins* (enable "Allow anonymous sign-ins" in Auth settings), so
-- auth.uid() always exists and Row Level Security + Realtime can isolate each customer's conversation.
-- Customers and staff NEVER write chat rows directly: messages are posted through server routes which
-- verify ownership/permission, enforce handover state and rate limits, then write with the service role.

-- ------------------------------------------------------------------ chatbot_settings (owner only; singleton)
create table public.chatbot_settings (
  id                    boolean primary key default true check (id),
  chatbot_enabled       boolean not null default true,
  ai_enabled            boolean not null default true,
  live_support_enabled  boolean not null default true,
  ai_auto_response      boolean not null default true,
  welcome_message       text not null default 'Welcome! I can help with our collection, sizes, orders and shipping. How can I help you today?',
  ai_personality        text not null default 'Warm, polished and concise, like a helpful boutique stylist.',
  ai_instructions       text not null default '',
  offline_message       text not null default 'Our team is currently offline. Leave your message and we will reply as soon as we are back.',
  handover_message      text not null default 'I have asked a member of our team to join. They will reply here shortly.',
  support_timezone      text not null default 'Asia/Karachi',
  support_hours         jsonb not null default '{
    "mon":{"open":"10:00","close":"20:00","closed":false},
    "tue":{"open":"10:00","close":"20:00","closed":false},
    "wed":{"open":"10:00","close":"20:00","closed":false},
    "thu":{"open":"10:00","close":"20:00","closed":false},
    "fri":{"open":"10:00","close":"20:00","closed":false},
    "sat":{"open":"10:00","close":"20:00","closed":false},
    "sun":{"open":"10:00","close":"20:00","closed":true}
  }'::jsonb,
  ai_provider           text not null default 'openai-compatible' check (ai_provider in ('openai-compatible', 'anthropic', 'gemini')),
  ai_model              text not null default '',
  knowledge_sources     jsonb not null default '{"products":true,"categories":true,"policies":true,"faqs":true,"contact":true,"custom":true}'::jsonb,
  max_ai_messages_per_conversation int not null default 60 check (max_ai_messages_per_conversation between 5 and 500),
  updated_by            uuid references auth.users (id) on delete set null,
  updated_at            timestamptz not null default now()
);
insert into public.chatbot_settings (id) values (true);
create trigger chatbot_settings_set_updated_at before update on public.chatbot_settings
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------ chatbot_knowledge (owner-curated extra knowledge)
create table public.chatbot_knowledge (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  content     text not null check (length(content) <= 8000),
  category    text not null default 'general',
  is_active   boolean not null default true,
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger chatbot_knowledge_set_updated_at before update on public.chatbot_knowledge
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------ conversations
create table public.conversations (
  id                   uuid primary key default gen_random_uuid(),
  customer_user_id     uuid not null references auth.users (id) on delete cascade,
  customer_name        text,
  customer_email       text,
  status               text not null default 'ai' check (status in ('ai', 'waiting_human', 'human', 'resolved')),
  assigned_to          uuid references auth.users (id) on delete set null,
  human_requested_at   timestamptz,
  resolved_at          timestamptz,
  resolved_by          uuid references auth.users (id) on delete set null,
  last_message_at      timestamptz not null default now(),
  last_message_preview text,
  unread_for_staff     int not null default 0 check (unread_for_staff >= 0),
  unread_for_customer  int not null default 0 check (unread_for_customer >= 0),
  ai_message_count     int not null default 0,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index conversations_customer_idx on public.conversations (customer_user_id, last_message_at desc);
create index conversations_status_idx on public.conversations (status, last_message_at desc);
create index conversations_assigned_idx on public.conversations (assigned_to) where assigned_to is not null;
create trigger conversations_set_updated_at before update on public.conversations
  for each row execute function public.set_updated_at();

create table public.conversation_messages (
  id               uuid primary key default gen_random_uuid(),
  conversation_id  uuid not null references public.conversations (id) on delete cascade,
  sender_type      text not null check (sender_type in ('customer', 'ai', 'staff', 'system')),
  sender_id        uuid references auth.users (id) on delete set null,
  sender_name      text,
  body             text not null check (length(body) between 1 and 4000),
  metadata         jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now()
);
create index conversation_messages_conv_idx on public.conversation_messages (conversation_id, created_at);

create table public.conversation_assignments (
  id               uuid primary key default gen_random_uuid(),
  conversation_id  uuid not null references public.conversations (id) on delete cascade,
  staff_id         uuid not null references auth.users (id) on delete cascade,
  assigned_by      uuid references auth.users (id) on delete set null,
  kind             text not null default 'claim' check (kind in ('claim', 'assign', 'transfer')),
  assigned_at      timestamptz not null default now(),
  ended_at         timestamptz
);
create index conversation_assignments_conv_idx on public.conversation_assignments (conversation_id, assigned_at desc);
create index conversation_assignments_staff_idx on public.conversation_assignments (staff_id) where ended_at is null;

create table public.conversation_events (
  id               uuid primary key default gen_random_uuid(),
  conversation_id  uuid not null references public.conversations (id) on delete cascade,
  event_type       text not null,  -- created, human_requested, claimed, assigned, transferred, returned_to_ai, resolved, reopened, ai_blocked_offtopic
  actor_type       text not null default 'system' check (actor_type in ('customer', 'staff', 'ai', 'system')),
  actor_id         uuid references auth.users (id) on delete set null,
  payload          jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now()
);
create index conversation_events_conv_idx on public.conversation_events (conversation_id, created_at);

-- ------------------------------------------------------------------ staff notifications
create table public.staff_notifications (
  id               uuid primary key default gen_random_uuid(),
  recipient_id     uuid not null references auth.users (id) on delete cascade,
  type             text not null check (type in ('new_conversation', 'customer_message', 'human_requested', 'assigned', 'staff_reply')),
  conversation_id  uuid references public.conversations (id) on delete cascade,
  title            text not null,
  body             text,
  read_at          timestamptz,
  created_at       timestamptz not null default now()
);
create index staff_notifications_recipient_idx on public.staff_notifications (recipient_id, read_at, created_at desc);

-- ------------------------------------------------------------------ rate limiting (durable across serverless instances)
create table public.rate_limits (
  key           text primary key,
  window_start  timestamptz not null default now(),
  hits          int not null default 0
);

create or replace function public.consume_rate_limit(p_key text, p_window_seconds int, p_max int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hits int;
begin
  insert into public.rate_limits as rl (key, window_start, hits)
  values (p_key, now(), 1)
  on conflict (key) do update
    set window_start = case when rl.window_start < now() - make_interval(secs => p_window_seconds) then now() else rl.window_start end,
        hits = case when rl.window_start < now() - make_interval(secs => p_window_seconds) then 1 else rl.hits + 1 end
  returning hits into v_hits;

  -- opportunistic cleanup keeps the table small
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;
  return v_hits <= p_max;
end;
$$;
revoke all on function public.consume_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, int, int) to service_role;

-- ------------------------------------------------------------------ access helper
create or replace function public.can_access_conversation(p_conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.conversations c
    where c.id = p_conversation
      and (
        c.customer_user_id = auth.uid()
        or public.has_permission('manage_chats')
        or (
          (public.has_permission('reply_to_chats') or public.has_permission('assign_conversations') or public.has_permission('resolve_conversations'))
          and (c.assigned_to = auth.uid() or c.assigned_to is null)
        )
      )
  );
$$;
grant execute on function public.can_access_conversation(uuid) to anon, authenticated, service_role;

-- ------------------------------------------------------------------ message trigger: counters + preview
create or replace function public.conversation_messages_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations c
     set last_message_at = new.created_at,
         last_message_preview = left(new.body, 140),
         unread_for_staff    = c.unread_for_staff    + case when new.sender_type = 'customer' then 1 else 0 end,
         unread_for_customer = c.unread_for_customer + case when new.sender_type in ('ai', 'staff') then 1 else 0 end,
         ai_message_count    = c.ai_message_count    + case when new.sender_type = 'ai' then 1 else 0 end
   where c.id = new.conversation_id;
  return null;
end;
$$;
create trigger conversation_messages_after_insert_trg after insert on public.conversation_messages
  for each row execute function public.conversation_messages_after_insert();

-- Mark read. Customers can only touch their own conversation; staff need access to it.
create or replace function public.mark_conversation_read(p_conversation uuid, p_as text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_as = 'customer' then
    update public.conversations set unread_for_customer = 0
     where id = p_conversation and customer_user_id = auth.uid();
  elsif p_as = 'staff' then
    if public.is_staff() and public.can_access_conversation(p_conversation) then
      update public.conversations set unread_for_staff = 0 where id = p_conversation;
    end if;
  end if;
end;
$$;
grant execute on function public.mark_conversation_read(uuid, text) to authenticated;

-- ------------------------------------------------------------------ RLS
alter table public.chatbot_settings          enable row level security;
alter table public.chatbot_knowledge         enable row level security;
alter table public.conversations             enable row level security;
alter table public.conversation_messages     enable row level security;
alter table public.conversation_assignments  enable row level security;
alter table public.conversation_events       enable row level security;
alter table public.staff_notifications       enable row level security;
alter table public.rate_limits               enable row level security;

-- settings & knowledge: owner only (the storefront reads the public subset through a server route)
create policy chatbot_settings_owner on public.chatbot_settings for all to authenticated
  using (public.is_owner()) with check (public.is_owner());
create policy chatbot_knowledge_owner on public.chatbot_knowledge for all to authenticated
  using (public.is_owner()) with check (public.is_owner());

-- conversations: customer sees own; staff see what permissions allow. NO client write policies.
create policy conversations_select on public.conversations for select to authenticated
  using (customer_user_id = auth.uid() or public.can_access_conversation(id));
create policy conversation_messages_select on public.conversation_messages for select to authenticated
  using (public.can_access_conversation(conversation_id));
create policy conversation_assignments_select on public.conversation_assignments for select to authenticated
  using (public.is_staff() and public.can_access_conversation(conversation_id));
create policy conversation_events_select on public.conversation_events for select to authenticated
  using (public.is_staff() and public.can_access_conversation(conversation_id));

-- notifications: recipients read and mark their own as read
create policy staff_notifications_select on public.staff_notifications for select to authenticated using (recipient_id = auth.uid());
create policy staff_notifications_update on public.staff_notifications for update to authenticated
  using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());
revoke update on public.staff_notifications from authenticated;
grant update (read_at) on public.staff_notifications to authenticated;

revoke insert, update, delete on public.conversations, public.conversation_messages,
  public.conversation_assignments, public.conversation_events from anon, authenticated;
revoke insert, delete on public.staff_notifications from anon, authenticated;
-- rate_limits: no policies at all => inaccessible to clients

-- ------------------------------------------------------------------ Realtime
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.conversations;
    alter publication supabase_realtime add table public.conversation_messages;
    alter publication supabase_realtime add table public.staff_notifications;
  end if;
end $$;

-- Private broadcast channels (typing indicators). Topic format: chat:<conversation uuid>
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'realtime')
     and exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'realtime' and c.relname = 'messages') then
    execute $p$
      create policy "chat broadcast read" on realtime.messages for select to authenticated
      using (
        case when realtime.topic() ~ '^chat:[0-9a-f-]{36}$'
             then public.can_access_conversation(substr(realtime.topic(), 6)::uuid)
             else false end
      )
    $p$;
    execute $p$
      create policy "chat broadcast write" on realtime.messages for insert to authenticated
      with check (
        case when realtime.topic() ~ '^chat:[0-9a-f-]{36}$'
             then public.can_access_conversation(substr(realtime.topic(), 6)::uuid)
             else false end
      )
    $p$;
  end if;
end $$;
