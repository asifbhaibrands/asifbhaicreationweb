-- 0005: customers, addresses, carts, wishlists, coupons, orders, payments, reviews

-- ------------------------------------------------------------------ customers
-- One row per person who registered or ordered. Linked to auth user when they have an account.
create table public.customers (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid unique references auth.users (id) on delete set null,
  email       text not null,
  full_name   text,
  phone       text,
  status      text not null default 'active' check (status in ('active', 'blocked')),
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index customers_email_key on public.customers (lower(email));
create trigger customers_set_updated_at before update on public.customers
  for each row execute function public.set_updated_at();

-- Replace the new-user trigger function so registrations also create a customer record.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(new.is_anonymous, false) then
    return new;
  end if;

  insert into public.profiles (id, email, full_name, phone)
  values (new.id, new.email, nullif(new.raw_user_meta_data ->> 'full_name', ''), nullif(new.raw_user_meta_data ->> 'phone', ''))
  on conflict (id) do nothing;

  -- staff accounts are not customers
  if not exists (select 1 from public.user_roles where user_id = new.id) and new.email is not null then
    insert into public.customers (user_id, email, full_name, phone)
    values (new.id, new.email, nullif(new.raw_user_meta_data ->> 'full_name', ''), nullif(new.raw_user_meta_data ->> 'phone', ''))
    on conflict (lower(email)) do update
      set user_id = coalesce(public.customers.user_id, excluded.user_id),
          full_name = coalesce(public.customers.full_name, excluded.full_name),
          phone = coalesce(public.customers.phone, excluded.phone);
  end if;
  return new;
end;
$$;

-- ------------------------------------------------------------------ addresses
create table public.addresses (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  label        text,
  full_name    text not null,
  phone        text not null,
  address_line text not null,
  city         text not null,
  province     text not null,
  postal_code  text,
  country      text not null default 'Pakistan',
  is_default   boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index addresses_user_idx on public.addresses (user_id);
create unique index addresses_one_default on public.addresses (user_id) where is_default;
create trigger addresses_set_updated_at before update on public.addresses
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------ carts & wishlists (signed-in persistence)
create table public.carts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null unique references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger carts_set_updated_at before update on public.carts
  for each row execute function public.set_updated_at();

create table public.cart_items (
  id          uuid primary key default gen_random_uuid(),
  cart_id     uuid not null references public.carts (id) on delete cascade,
  variant_id  uuid not null references public.product_variants (id) on delete cascade,
  quantity    int not null check (quantity between 1 and 20),
  created_at  timestamptz not null default now(),
  unique (cart_id, variant_id)
);

create table public.wishlists (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null unique references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);
create table public.wishlist_items (
  id           uuid primary key default gen_random_uuid(),
  wishlist_id  uuid not null references public.wishlists (id) on delete cascade,
  product_id   uuid not null references public.products (id) on delete cascade,
  created_at   timestamptz not null default now(),
  unique (wishlist_id, product_id)
);

-- ------------------------------------------------------------------ coupons
create table public.coupons (
  id                  uuid primary key default gen_random_uuid(),
  code                text not null,
  description         text,
  discount_type       text not null check (discount_type in ('percentage', 'fixed')),
  discount_value      numeric(12,2) not null check (discount_value > 0),
  max_discount_amount numeric(12,2) check (max_discount_amount is null or max_discount_amount > 0),
  min_order_amount    numeric(12,2) not null default 0 check (min_order_amount >= 0),
  usage_limit         int check (usage_limit is null or usage_limit > 0),
  per_customer_limit  int not null default 1 check (per_customer_limit > 0),
  used_count          int not null default 0 check (used_count >= 0),
  starts_at           timestamptz,
  expires_at          timestamptz,
  is_active           boolean not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint coupon_pct_range check (discount_type <> 'percentage' or discount_value <= 100),
  constraint coupon_code_format check (code ~ '^[A-Z0-9_-]{3,32}$')
);
create unique index coupons_code_key on public.coupons (code);
create trigger coupons_set_updated_at before update on public.coupons
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------ orders
create sequence public.order_number_seq start 1001;

create table public.orders (
  id                 uuid primary key default gen_random_uuid(),
  order_number       text not null default ('ABC-' || nextval('public.order_number_seq')),
  user_id            uuid references auth.users (id) on delete set null,
  customer_id        uuid references public.customers (id) on delete set null,
  email              text not null,
  phone              text not null,
  shipping_name      text not null,
  shipping_address   text not null,
  shipping_city      text not null,
  shipping_province  text not null,
  shipping_postal    text,
  shipping_country   text not null default 'Pakistan',
  status             text not null default 'pending' check (status in ('pending','confirmed','processing','shipped','delivered','cancelled')),
  payment_status     text not null default 'pending' check (payment_status in ('pending','paid','failed','refunded')),
  payment_method     text not null check (payment_method in ('cod', 'online')),
  currency           text not null default 'PKR',
  subtotal           numeric(12,2) not null check (subtotal >= 0),
  discount_total     numeric(12,2) not null default 0 check (discount_total >= 0),
  shipping_total     numeric(12,2) not null default 0 check (shipping_total >= 0),
  total              numeric(12,2) not null check (total >= 0),
  coupon_id          uuid references public.coupons (id) on delete set null,
  coupon_code        text,
  customer_note      text,
  courier            text,
  tracking_number    text,
  tracking_url       text,
  cancelled_reason   text,
  placed_at          timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create unique index orders_number_key on public.orders (order_number);
create index orders_user_idx on public.orders (user_id, placed_at desc);
create index orders_customer_idx on public.orders (customer_id);
create index orders_status_idx on public.orders (status, placed_at desc);
create index orders_payment_status_idx on public.orders (payment_status);
create index orders_email_idx on public.orders (lower(email));
create index orders_placed_idx on public.orders (placed_at desc);
create trigger orders_set_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

create table public.order_items (
  id             uuid primary key default gen_random_uuid(),
  order_id       uuid not null references public.orders (id) on delete cascade,
  product_id     uuid references public.products (id) on delete set null,
  variant_id     uuid references public.product_variants (id) on delete set null,
  product_name   text not null,
  sku            text,
  size           text,
  color          text,
  image_url      text,
  unit_price     numeric(12,2) not null check (unit_price >= 0),
  quantity       int not null check (quantity > 0),
  line_total     numeric(12,2) not null check (line_total >= 0)
);
create index order_items_order_idx on public.order_items (order_id);
create index order_items_product_idx on public.order_items (product_id);

create table public.order_events (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders (id) on delete cascade,
  event_type  text not null,   -- placed, status_changed, payment_status_changed, cancelled, refunded, tracking_updated
  from_value  text,
  to_value    text,
  note        text,
  actor_id    uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index order_events_order_idx on public.order_events (order_id, created_at);

create table public.order_notes (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders (id) on delete cascade,
  body        text not null check (length(body) between 1 and 4000),
  author_id   uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index order_notes_order_idx on public.order_notes (order_id, created_at);

-- ------------------------------------------------------------------ payments
create table public.payments (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references public.orders (id) on delete cascade,
  provider      text not null,                 -- 'cod' or the gateway key
  provider_ref  text,                          -- gateway transaction / session id
  amount        numeric(12,2) not null check (amount >= 0),
  currency      text not null default 'PKR',
  status        text not null default 'pending' check (status in ('pending','paid','failed','refunded')),
  raw_event     jsonb,                         -- last verified webhook payload
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index payments_order_idx on public.payments (order_id);
create unique index payments_provider_ref_key on public.payments (provider, provider_ref) where provider_ref is not null;
create trigger payments_set_updated_at before update on public.payments
  for each row execute function public.set_updated_at();

create table public.coupon_usages (
  id               uuid primary key default gen_random_uuid(),
  coupon_id        uuid not null references public.coupons (id) on delete cascade,
  order_id         uuid not null unique references public.orders (id) on delete cascade,
  user_id          uuid references auth.users (id) on delete set null,
  email            text not null,
  discount_amount  numeric(12,2) not null check (discount_amount >= 0),
  created_at       timestamptz not null default now()
);
create index coupon_usages_coupon_idx on public.coupon_usages (coupon_id, lower(email));

-- ------------------------------------------------------------------ reviews
create table public.reviews (
  id                    uuid primary key default gen_random_uuid(),
  product_id            uuid not null references public.products (id) on delete cascade,
  user_id               uuid not null references auth.users (id) on delete cascade,
  author_name           text not null,
  rating                int not null check (rating between 1 and 5),
  title                 text check (title is null or length(title) <= 120),
  body                  text check (body is null or length(body) <= 2000),
  status                text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  is_verified_purchase  boolean not null default false,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (product_id, user_id)
);
create index reviews_product_idx on public.reviews (product_id, status, created_at desc);
create trigger reviews_set_updated_at before update on public.reviews
  for each row execute function public.set_updated_at();

create or replace function public.refresh_product_rating(p_product uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.products p
     set rating_avg = coalesce((select round(avg(rating)::numeric, 2) from public.reviews r where r.product_id = p_product and r.status = 'approved'), 0),
         rating_count = (select count(*) from public.reviews r where r.product_id = p_product and r.status = 'approved')
   where p.id = p_product;
$$;
revoke all on function public.refresh_product_rating(uuid) from public, anon, authenticated;

create or replace function public.reviews_after_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.refresh_product_rating(coalesce(new.product_id, old.product_id));
  return null;
end;
$$;
create trigger reviews_refresh_rating after insert or update or delete on public.reviews
  for each row execute function public.reviews_after_change();

-- verified-purchase flag is computed in the database, never trusted from the client
create or replace function public.reviews_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.status := 'pending';
  new.is_verified_purchase := exists (
    select 1 from public.orders o join public.order_items oi on oi.order_id = o.id
    where o.user_id = new.user_id and oi.product_id = new.product_id and o.status = 'delivered'
  );
  return new;
end;
$$;
create trigger reviews_before_insert_trg before insert on public.reviews
  for each row execute function public.reviews_before_insert();

-- ------------------------------------------------------------------ RLS
alter table public.customers      enable row level security;
alter table public.addresses      enable row level security;
alter table public.carts          enable row level security;
alter table public.cart_items     enable row level security;
alter table public.wishlists      enable row level security;
alter table public.wishlist_items enable row level security;
alter table public.coupons        enable row level security;
alter table public.coupon_usages  enable row level security;
alter table public.orders         enable row level security;
alter table public.order_items    enable row level security;
alter table public.order_events   enable row level security;
alter table public.order_notes    enable row level security;
alter table public.payments       enable row level security;
alter table public.reviews        enable row level security;

-- customers
create policy customers_select_own   on public.customers for select to authenticated using (user_id = auth.uid());
create policy customers_select_staff on public.customers for select to authenticated using (public.has_permission('manage_customers') or public.has_permission('view_orders'));
create policy customers_update_staff on public.customers for update to authenticated
  using (public.has_permission('manage_customers')) with check (public.has_permission('manage_customers'));
revoke insert, delete on public.customers from anon, authenticated;

-- addresses: owner only
create policy addresses_own on public.addresses for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- carts / wishlists: owner only
create policy carts_own on public.carts for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy cart_items_own on public.cart_items for all to authenticated
  using (exists (select 1 from public.carts c where c.id = cart_id and c.user_id = auth.uid()))
  with check (exists (select 1 from public.carts c where c.id = cart_id and c.user_id = auth.uid()));
create policy wishlists_own on public.wishlists for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy wishlist_items_own on public.wishlist_items for all to authenticated
  using (exists (select 1 from public.wishlists w where w.id = wishlist_id and w.user_id = auth.uid()))
  with check (exists (select 1 from public.wishlists w where w.id = wishlist_id and w.user_id = auth.uid()));

-- coupons: customers never list coupons (validation happens in a server function)
create policy coupons_staff_all on public.coupons for all to authenticated
  using (public.has_permission('manage_coupons')) with check (public.has_permission('manage_coupons'));
create policy coupon_usages_staff_read on public.coupon_usages for select to authenticated using (public.has_permission('manage_coupons') or public.has_permission('view_orders'));

-- orders: customers read their own; staff read all; writes only via server functions
create policy orders_select_own   on public.orders for select to authenticated using (user_id = auth.uid());
create policy orders_select_staff on public.orders for select to authenticated using (public.has_permission('view_orders') or public.has_permission('manage_orders'));
create policy order_items_select_own on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));
create policy order_items_select_staff on public.order_items for select to authenticated
  using (public.has_permission('view_orders') or public.has_permission('manage_orders'));
create policy order_events_select_own on public.order_events for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));
create policy order_events_select_staff on public.order_events for select to authenticated
  using (public.has_permission('view_orders') or public.has_permission('manage_orders'));
create policy order_notes_staff on public.order_notes for select to authenticated
  using (public.has_permission('view_orders') or public.has_permission('manage_orders'));
create policy payments_select_staff on public.payments for select to authenticated
  using (public.has_permission('manage_orders') or public.has_permission('view_orders'));
create policy payments_select_own on public.payments for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));
revoke insert, update, delete on public.orders, public.order_items, public.order_events, public.order_notes,
  public.payments, public.coupon_usages from anon, authenticated;

-- reviews: public can read approved; users insert their own (status forced to pending by trigger); staff moderate
create policy reviews_public_read on public.reviews for select to anon, authenticated using (status = 'approved');
create policy reviews_select_own  on public.reviews for select to authenticated using (user_id = auth.uid());
create policy reviews_insert_own  on public.reviews for insert to authenticated with check (user_id = auth.uid());
create policy reviews_staff_all   on public.reviews for all to authenticated
  using (public.has_permission('manage_products')) with check (public.has_permission('manage_products'));
