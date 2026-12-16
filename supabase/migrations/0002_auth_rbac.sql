-- 0002: profiles, roles, permissions, staff invitations, RBAC helper functions
--
-- Model
--   * Every auth user gets a `profiles` row (except anonymous chat guests).
--   * `user_roles` holds ONLY privileged users (owner / staff). A user with no row is a customer.
--   * Effective staff permissions = role permissions + extra_permissions - denied_permissions.
--   * The owner implicitly has every permission and the owner-only capabilities.
--   * Clients can never write to user_roles / staff_* tables. All writes happen server-side
--     (service role) after an owner check in the Next.js server code. This is what prevents
--     role escalation.

-- ------------------------------------------------------------------ profiles
create table public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  email          text,
  full_name      text,
  phone          text,
  avatar_url     text,
  account_status text not null default 'active' check (account_status in ('active', 'suspended')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index profiles_email_idx on public.profiles (lower(email));
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------ permission catalogue
create table public.staff_permissions (
  key         text primary key,
  label       text not null,
  description text,
  group_name  text not null,
  sort_order  int not null default 0
);

insert into public.staff_permissions (key, label, group_name, sort_order, description) values
  ('view_dashboard',      'View dashboard',        'General',   10, 'See the admin overview'),
  ('view_analytics',      'View analytics',        'General',   20, 'See charts and sales analytics'),
  ('view_reports',        'View reports',          'General',   30, 'See exportable business reports'),
  ('manage_products',     'Manage products',       'Catalogue', 40, 'Create, edit, publish and delete products and variants'),
  ('manage_categories',   'Manage categories',     'Catalogue', 50, 'Create and edit categories and collections'),
  ('manage_inventory',    'Manage inventory',      'Catalogue', 60, 'Adjust stock and view inventory history'),
  ('view_orders',         'View orders',           'Sales',     70, 'View orders and order details'),
  ('manage_orders',       'Manage orders',         'Sales',     80, 'Update order/payment status, cancel and refund'),
  ('manage_customers',    'Manage customers',      'Sales',     90, 'View and manage customer accounts'),
  ('manage_coupons',      'Manage coupons',        'Sales',    100, 'Create and edit discount coupons'),
  ('manage_content',      'Manage website content','Content',  110, 'Edit About, Contact, FAQ, footer and homepage text'),
  ('manage_banners',      'Manage banners',        'Content',  120, 'Edit homepage banners and promotional images'),
  ('manage_chats',        'Manage chats',          'Support',  130, 'See every customer conversation'),
  ('reply_to_chats',      'Reply to customer chats','Support', 140, 'Reply in conversations assigned to you or waiting for staff'),
  ('assign_conversations','Assign conversations',  'Support',  150, 'Assign and transfer conversations'),
  ('resolve_conversations','Resolve conversations','Support',  160, 'Resolve and reopen conversations');

-- ------------------------------------------------------------------ roles
create table public.staff_roles (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  description text,
  is_system   boolean not null default false,
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index staff_roles_name_key on public.staff_roles (lower(name));
create trigger staff_roles_set_updated_at before update on public.staff_roles
  for each row execute function public.set_updated_at();

create table public.staff_role_permissions (
  role_id        uuid not null references public.staff_roles (id) on delete cascade,
  permission_key text not null references public.staff_permissions (key) on delete cascade,
  primary key (role_id, permission_key)
);

-- Predefined roles
with r as (
  insert into public.staff_roles (name, description, is_system) values
    ('Manager',            'Full operational access except owner-only settings', true),
    ('Order Manager',      'Processes and fulfils customer orders',              true),
    ('Inventory Manager',  'Maintains products, categories and stock',            true),
    ('Content Manager',    'Maintains website content and banners',               true),
    ('Customer Support',   'Answers customer chats and looks up orders',          true)
  returning id, name
)
insert into public.staff_role_permissions (role_id, permission_key)
select r.id, p.key
from r
join lateral (
  select key from public.staff_permissions
  where
    (r.name = 'Manager')
    or (r.name = 'Order Manager'     and key in ('view_dashboard','view_orders','manage_orders','manage_customers','view_reports','manage_coupons'))
    or (r.name = 'Inventory Manager' and key in ('view_dashboard','manage_products','manage_categories','manage_inventory','view_reports'))
    or (r.name = 'Content Manager'   and key in ('view_dashboard','manage_content','manage_banners','manage_categories'))
    or (r.name = 'Customer Support'  and key in ('view_dashboard','view_orders','manage_customers','reply_to_chats','resolve_conversations'))
) p on true;

-- ------------------------------------------------------------------ user_roles
create table public.user_roles (
  user_id            uuid primary key references auth.users (id) on delete cascade,
  role               text not null check (role in ('owner', 'staff')),
  staff_role_id      uuid references public.staff_roles (id) on delete set null,
  extra_permissions  text[] not null default '{}',
  denied_permissions text[] not null default '{}',
  is_active          boolean not null default true,
  created_by         uuid references auth.users (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint staff_needs_role check (role = 'owner' or staff_role_id is not null or cardinality(extra_permissions) > 0)
);
-- Exactly one owner can exist.
create unique index user_roles_single_owner on public.user_roles ((role)) where role = 'owner';
create index user_roles_staff_role_idx on public.user_roles (staff_role_id);
create trigger user_roles_set_updated_at before update on public.user_roles
  for each row execute function public.set_updated_at();

-- Guard: the owner row cannot be demoted, deactivated or deleted by accident.
-- Intentional ownership transfer must set `app.allow_owner_change = on` inside a transaction (see SUPABASE_SETUP.md).
create or replace function public.guard_owner_row()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('app.allow_owner_change', true), 'off') = 'on' then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' then
    if old.role = 'owner' then
      raise exception 'The owner role cannot be deleted';
    end if;
    return old;
  end if;
  if tg_op = 'UPDATE' then
    if old.role = 'owner' and (new.role <> 'owner' or new.is_active = false) then
      raise exception 'The owner role cannot be changed or deactivated';
    end if;
    if old.role <> 'owner' and new.role = 'owner' then
      raise exception 'Promoting a user to owner is not allowed';
    end if;
  end if;
  return new;
end;
$$;
create trigger user_roles_guard_owner before update or delete on public.user_roles
  for each row execute function public.guard_owner_row();

-- ------------------------------------------------------------------ staff invitations
create table public.staff_invitations (
  id                uuid primary key default gen_random_uuid(),
  email             text not null,
  full_name         text,
  staff_role_id     uuid references public.staff_roles (id) on delete set null,
  extra_permissions text[] not null default '{}',
  status            text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  invited_by        uuid references auth.users (id) on delete set null,
  user_id           uuid references auth.users (id) on delete set null,
  expires_at        timestamptz not null default (now() + interval '7 days'),
  accepted_at       timestamptz,
  created_at        timestamptz not null default now()
);
create index staff_invitations_email_idx on public.staff_invitations (lower(email));

-- ------------------------------------------------------------------ RBAC helper functions
create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles ur
    where ur.user_id = auth.uid() and ur.role = 'owner' and ur.is_active
  );
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles ur
    where ur.user_id = auth.uid() and ur.is_active
  );
$$;

-- Does the given user hold a permission? (owner => always)
create or replace function public.user_has_permission(p_user uuid, p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select
      case
        when ur.role = 'owner' then true
        when p_permission = any (ur.denied_permissions) then false
        when p_permission = any (ur.extra_permissions) then true
        else exists (
          select 1 from public.staff_role_permissions srp
          where srp.role_id = ur.staff_role_id and srp.permission_key = p_permission
        )
      end
    from public.user_roles ur
    where ur.user_id = p_user and ur.is_active
  ), false);
$$;

create or replace function public.has_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.user_has_permission(auth.uid(), p_permission);
$$;

-- Full effective permission list (used by the Next.js server to build the session context)
create or replace function public.effective_permissions(p_user uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(sp.key order by sp.sort_order), '{}')
  from public.staff_permissions sp
  where public.user_has_permission(p_user, sp.key);
$$;

-- Only the service role (server) may ask about arbitrary users.
revoke all on function public.user_has_permission(uuid, text) from public, anon, authenticated;
revoke all on function public.effective_permissions(uuid) from public, anon, authenticated;
grant execute on function public.user_has_permission(uuid, text) to service_role;
grant execute on function public.effective_permissions(uuid) to service_role;
grant execute on function public.is_owner() to anon, authenticated, service_role;
grant execute on function public.is_staff() to anon, authenticated, service_role;
grant execute on function public.has_permission(text) to anon, authenticated, service_role;

-- ------------------------------------------------------------------ new-user trigger
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- anonymous chat guests do not get a profile
  if coalesce(new.is_anonymous, false) then
    return new;
  end if;
  insert into public.profiles (id, email, full_name, phone)
  values (
    new.id,
    new.email,
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'phone', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------------------ RLS
alter table public.profiles               enable row level security;
alter table public.staff_permissions      enable row level security;
alter table public.staff_roles            enable row level security;
alter table public.staff_role_permissions enable row level security;
alter table public.user_roles             enable row level security;
alter table public.staff_invitations      enable row level security;

-- profiles: own row; staff with manage_customers can read all. Customers can update only safe columns.
create policy profiles_select_own   on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_select_staff on public.profiles for select to authenticated using (public.has_permission('manage_customers') or public.has_permission('view_orders'));
create policy profiles_update_own   on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.profiles from authenticated;
grant update (full_name, phone, avatar_url) on public.profiles to authenticated;
revoke insert, delete on public.profiles from authenticated, anon;

-- catalogue of permission keys is readable by any signed-in staff member (needed for UI labels)
create policy staff_permissions_select on public.staff_permissions for select to authenticated using (public.is_staff());
create policy staff_roles_select       on public.staff_roles for select to authenticated using (public.is_staff());
create policy staff_role_perms_select  on public.staff_role_permissions for select to authenticated using (public.is_staff());

-- user_roles: a user may read their own row, the owner may read all. NO write policies exist => writes denied.
create policy user_roles_select_own   on public.user_roles for select to authenticated using (user_id = auth.uid());
create policy user_roles_select_owner on public.user_roles for select to authenticated using (public.is_owner());

create policy staff_invitations_select_owner on public.staff_invitations for select to authenticated using (public.is_owner());

revoke insert, update, delete on public.user_roles, public.staff_roles, public.staff_role_permissions,
  public.staff_permissions, public.staff_invitations from anon, authenticated;
