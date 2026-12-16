-- 0003: catalogue (categories, collections, products, images, variants, inventory movements)

-- ------------------------------------------------------------------ categories
create table public.categories (
  id               uuid primary key default gen_random_uuid(),
  parent_id        uuid references public.categories (id) on delete set null,
  name             text not null,
  slug             text not null,
  description      text,
  image_url        text,
  image_public_id  text,
  image_alt        text,
  seo_title        text,
  seo_description  text,
  keywords         text[] not null default '{}',
  sort_order       int not null default 0,
  is_visible       boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint categories_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint categories_no_self_parent check (parent_id is null or parent_id <> id)
);
create unique index categories_slug_key on public.categories (slug);
create index categories_parent_idx on public.categories (parent_id);
create trigger categories_set_updated_at before update on public.categories
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------ collections
create table public.collections (
  id                     uuid primary key default gen_random_uuid(),
  name                   text not null,
  slug                   text not null,
  description            text,
  banner_url             text,
  banner_public_id       text,
  banner_alt             text,
  seo_title              text,
  seo_description        text,
  keywords               text[] not null default '{}',
  is_featured            boolean not null default false,
  is_visible             boolean not null default true,
  sort_order             int not null default 0,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint collections_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
create unique index collections_slug_key on public.collections (slug);
create trigger collections_set_updated_at before update on public.collections
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------ products
create table public.products (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  slug             text not null,
  description      text,
  details          text,                      -- fabric, care, fit notes
  category_id      uuid references public.categories (id) on delete set null,
  base_price       numeric(12,2) not null check (base_price >= 0),
  sale_price       numeric(12,2) check (sale_price is null or (sale_price >= 0 and sale_price < base_price)),
  sku              text,
  status           text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  is_new_arrival   boolean not null default false,
  is_best_seller   boolean not null default false,
  is_featured      boolean not null default false,
  size_guide       text,
  seo_title        text,
  seo_description  text,
  keywords         text[] not null default '{}',
  rating_avg       numeric(3,2) not null default 0,
  rating_count     int not null default 0,
  published_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint products_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
create unique index products_slug_key on public.products (slug);
create unique index products_sku_key on public.products (lower(sku)) where sku is not null;
create index products_category_idx on public.products (category_id);
create index products_status_idx on public.products (status, published_at desc);
create index products_flags_idx on public.products (is_new_arrival, is_best_seller, is_featured) where status = 'published';
create index products_name_trgm_idx on public.products using gin (name extensions.gin_trgm_ops);
create trigger products_set_updated_at before update on public.products
  for each row execute function public.set_updated_at();

create or replace function public.products_set_published_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') and new.published_at is null then
    new.published_at = now();
  end if;
  return new;
end;
$$;
create trigger products_published_at before insert or update on public.products
  for each row execute function public.products_set_published_at();

create table public.product_collections (
  product_id    uuid not null references public.products (id) on delete cascade,
  collection_id uuid not null references public.collections (id) on delete cascade,
  sort_order    int not null default 0,
  primary key (product_id, collection_id)
);
create index product_collections_collection_idx on public.product_collections (collection_id);

-- ------------------------------------------------------------------ images
create table public.product_images (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products (id) on delete cascade,
  url         text not null,
  public_id   text,                    -- Cloudinary asset id (for deletion)
  alt_text    text,
  color       text,                    -- optional: image belongs to a colour
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);
create index product_images_product_idx on public.product_images (product_id, sort_order);

-- ------------------------------------------------------------------ variants
create table public.product_variants (
  id                   uuid primary key default gen_random_uuid(),
  product_id           uuid not null references public.products (id) on delete cascade,
  sku                  text not null,
  size                 text,
  color                text,
  color_hex            text check (color_hex is null or color_hex ~ '^#[0-9a-fA-F]{6}$'),
  price_override       numeric(12,2) check (price_override is null or price_override >= 0),
  stock_quantity       int not null default 0 check (stock_quantity >= 0),
  low_stock_threshold  int not null default 3 check (low_stock_threshold >= 0),
  is_active            boolean not null default true,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create unique index product_variants_sku_key on public.product_variants (lower(sku));
create unique index product_variants_combo_key on public.product_variants (product_id, coalesce(lower(size), ''), coalesce(lower(color), ''));
create index product_variants_product_idx on public.product_variants (product_id);
create index product_variants_low_stock_idx on public.product_variants (stock_quantity) where is_active;
create trigger product_variants_set_updated_at before update on public.product_variants
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------ inventory movements
create table public.inventory_movements (
  id             uuid primary key default gen_random_uuid(),
  variant_id     uuid not null references public.product_variants (id) on delete cascade,
  delta          int not null check (delta <> 0),
  balance_after  int not null check (balance_after >= 0),
  reason         text not null check (reason in ('initial','restock','correction','damage','return','sale','order_cancelled','manual')),
  reference_type text,
  reference_id   uuid,
  note           text,
  created_by     uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now()
);
create index inventory_movements_variant_idx on public.inventory_movements (variant_id, created_at desc);

-- Stock adjustments are only performed through this function so every change is logged atomically.
create or replace function public.adjust_stock(
  p_variant_id uuid,
  p_delta int,
  p_reason text,
  p_note text default null,
  p_actor uuid default null,
  p_reference_type text default null,
  p_reference_id uuid default null
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new int;
begin
  if p_delta = 0 then
    raise exception 'delta must not be zero';
  end if;
  update public.product_variants
     set stock_quantity = stock_quantity + p_delta
   where id = p_variant_id
  returning stock_quantity into v_new;
  if not found then
    raise exception 'variant not found';
  end if;
  -- check constraint (stock_quantity >= 0) raises automatically if the adjustment would go negative
  insert into public.inventory_movements (variant_id, delta, balance_after, reason, reference_type, reference_id, note, created_by)
  values (p_variant_id, p_delta, v_new, p_reason, p_reference_type, p_reference_id, p_note, p_actor);
  return v_new;
end;
$$;
revoke all on function public.adjust_stock(uuid, int, text, text, uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.adjust_stock(uuid, int, text, text, uuid, text, uuid) to service_role;

-- ------------------------------------------------------------------ RLS
alter table public.categories          enable row level security;
alter table public.collections         enable row level security;
alter table public.products            enable row level security;
alter table public.product_collections enable row level security;
alter table public.product_images      enable row level security;
alter table public.product_variants    enable row level security;
alter table public.inventory_movements enable row level security;

-- public reads
create policy categories_public_read  on public.categories  for select to anon, authenticated using (is_visible or public.has_permission('manage_categories'));
create policy collections_public_read on public.collections for select to anon, authenticated using (is_visible or public.has_permission('manage_categories'));
create policy products_public_read    on public.products    for select to anon, authenticated using (status = 'published' or public.has_permission('manage_products') or public.has_permission('manage_inventory'));
create policy product_collections_public_read on public.product_collections for select to anon, authenticated using (true);
create policy product_images_public_read on public.product_images for select to anon, authenticated using (
  exists (select 1 from public.products p where p.id = product_id and (p.status = 'published' or public.has_permission('manage_products')))
);
create policy product_variants_public_read on public.product_variants for select to anon, authenticated using (
  exists (select 1 from public.products p where p.id = product_id and (p.status = 'published' or public.has_permission('manage_products') or public.has_permission('manage_inventory')))
);

-- staff writes (defence in depth; the app also checks on the server)
create policy categories_staff_write on public.categories for all to authenticated
  using (public.has_permission('manage_categories')) with check (public.has_permission('manage_categories'));
create policy collections_staff_write on public.collections for all to authenticated
  using (public.has_permission('manage_categories')) with check (public.has_permission('manage_categories'));
create policy products_staff_write on public.products for all to authenticated
  using (public.has_permission('manage_products')) with check (public.has_permission('manage_products'));
create policy product_collections_staff_write on public.product_collections for all to authenticated
  using (public.has_permission('manage_products') or public.has_permission('manage_categories'))
  with check (public.has_permission('manage_products') or public.has_permission('manage_categories'));
create policy product_images_staff_write on public.product_images for all to authenticated
  using (public.has_permission('manage_products')) with check (public.has_permission('manage_products'));
create policy product_variants_staff_write on public.product_variants for all to authenticated
  using (public.has_permission('manage_products') or public.has_permission('manage_inventory'))
  with check (public.has_permission('manage_products') or public.has_permission('manage_inventory'));

create policy inventory_movements_staff_read on public.inventory_movements for select to authenticated
  using (public.has_permission('manage_inventory') or public.has_permission('manage_products'));
revoke insert, update, delete on public.inventory_movements from anon, authenticated;
