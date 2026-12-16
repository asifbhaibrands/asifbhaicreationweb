-- 0004: business settings, website content, homepage banners, newsletter, audit log

-- ------------------------------------------------------------------ business_settings (single row)
create table public.business_settings (
  id          boolean primary key default true check (id),   -- guarantees a single row
  general     jsonb not null default '{}'::jsonb,
  address     jsonb not null default '{}'::jsonb,
  branding    jsonb not null default '{}'::jsonb,
  social      jsonb not null default '{}'::jsonb,
  store       jsonb not null default '{}'::jsonb,
  policies    jsonb not null default '{}'::jsonb,
  seo         jsonb not null default '{}'::jsonb,
  updated_by  uuid references auth.users (id) on delete set null,
  updated_at  timestamptz not null default now()
);
create trigger business_settings_set_updated_at before update on public.business_settings
  for each row execute function public.set_updated_at();

-- NOTE: secrets (payment keys, Cloudinary secret, AI key) are NEVER stored here. They live in server env vars.
-- Contact details are intentionally empty: the owner enters real ones in Admin > Settings.
insert into public.business_settings (id, general, address, branding, social, store, policies, seo) values (
  true,
  jsonb_build_object(
    'business_name', 'Asif Bhai Creation',
    'boutique_name', 'Asif Bhai Creation',
    'description',   'Considered clothing for women, from everyday pieces to bridal commissions.',
    'email', '', 'phone', '', 'whatsapp', ''
  ),
  jsonb_build_object('country', 'Pakistan', 'province', '', 'city', '', 'address_line', '', 'postal_code', ''),
  jsonb_build_object(
    'logo_url', '/brand/asif_bhai_creation_logo.png', 'logo_public_id', '',
    'footer_logo_url', '/brand/asif_bhai_creation_logo.png', 'footer_logo_public_id', '',
    'favicon_url', '', 'favicon_public_id', '',
    'primary_color', '#0a0a0a', 'accent_color', '#8a6d3b'
  ),
  jsonb_build_object('instagram', '', 'facebook', '', 'tiktok', '', 'pinterest', '', 'youtube', '', 'other', '[]'::jsonb),
  jsonb_build_object(
    'currency', 'PKR', 'currency_locale', 'en-PK', 'currency_display', 'code',
    'default_shipping', 0, 'free_shipping_threshold', null,
    'store_available', true, 'maintenance_mode', false,
    'cod_enabled', true, 'online_payment_enabled', false, 'online_payment_label', 'Pay online',
    'auto_confirm_cod', false,
    'low_stock_default', 3
  ),
  jsonb_build_object('privacy', '', 'terms', '', 'returns', '', 'refunds', '', 'shipping', ''),
  jsonb_build_object(
    'default_title', 'Asif Bhai Creation | Boutique Fashion',
    'default_description', 'Considered clothing for women, from everyday pieces to bridal commissions.',
    'og_image_url', '', 'organization_name', 'Asif Bhai Creation', 'organization_same_as', '[]'::jsonb
  )
);

-- ------------------------------------------------------------------ website_content (keyed JSON blocks)
create table public.website_content (
  key         text primary key check (key ~ '^[a-z0-9_.-]+$'),
  title       text,
  content     jsonb not null default '{}'::jsonb,
  updated_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger website_content_set_updated_at before update on public.website_content
  for each row execute function public.set_updated_at();

insert into public.website_content (key, title, content) values
  ('home.sections', 'Homepage section headings', jsonb_build_object(
    'new_arrivals_title', 'New Arrivals', 'new_arrivals_subtitle', '',
    'best_sellers_title', 'Best Sellers', 'best_sellers_subtitle', '',
    'collections_title', 'Collections', 'categories_title', 'Shop by category',
    'editorial_title', 'The Edit', 'editorial_body', '',
    'social_title', 'Follow us'
  )),
  ('about', 'About us', jsonb_build_object('headline', 'About Asif Bhai Creation', 'body', '', 'image_url', '', 'image_alt', '')),
  ('contact', 'Contact page', jsonb_build_object('headline', 'Contact us', 'intro', '', 'hours', '', 'map_embed_url', '')),
  ('faq', 'FAQ', jsonb_build_object('items', '[]'::jsonb)),
  ('footer', 'Footer', jsonb_build_object('tagline', '', 'copyright', '', 'columns', '[]'::jsonb)),
  ('newsletter', 'Newsletter', jsonb_build_object('enabled', true, 'headline', 'Join our newsletter', 'body', 'New arrivals and private offers, straight to your inbox.', 'button_label', 'Subscribe')),
  ('announcement', 'Announcement bar', jsonb_build_object('enabled', false, 'messages', '[]'::jsonb)),
  ('size_guide', 'Default size guide', jsonb_build_object('body', ''));

-- ------------------------------------------------------------------ homepage_banners
create table public.homepage_banners (
  id               uuid primary key default gen_random_uuid(),
  placement        text not null default 'hero' check (placement in ('hero', 'promo', 'editorial', 'category_strip')),
  eyebrow          text,
  title            text,
  subtitle         text,
  cta_label        text,
  cta_url          text,
  image_url        text,
  image_public_id  text,
  mobile_image_url text,
  mobile_public_id text,
  image_alt        text,
  text_theme       text not null default 'light' check (text_theme in ('light', 'dark')),
  sort_order       int not null default 0,
  is_active        boolean not null default true,
  starts_at        timestamptz,
  ends_at          timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index homepage_banners_placement_idx on public.homepage_banners (placement, sort_order) where is_active;
create trigger homepage_banners_set_updated_at before update on public.homepage_banners
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------ newsletter
create table public.newsletter_subscribers (
  id          uuid primary key default gen_random_uuid(),
  email       text not null,
  status      text not null default 'subscribed' check (status in ('subscribed', 'unsubscribed')),
  source      text,
  created_at  timestamptz not null default now()
);
create unique index newsletter_subscribers_email_key on public.newsletter_subscribers (lower(email));

-- ------------------------------------------------------------------ audit log
create table public.audit_logs (
  id           uuid primary key default gen_random_uuid(),
  actor_id     uuid references auth.users (id) on delete set null,
  actor_email  text,
  actor_role   text,
  action       text not null,
  entity_type  text,
  entity_id    text,
  metadata     jsonb not null default '{}'::jsonb,
  ip           text,
  created_at   timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);

-- ------------------------------------------------------------------ RLS
alter table public.business_settings     enable row level security;
alter table public.website_content       enable row level security;
alter table public.homepage_banners      enable row level security;
alter table public.newsletter_subscribers enable row level security;
alter table public.audit_logs            enable row level security;

create policy business_settings_read  on public.business_settings for select to anon, authenticated using (true);
create policy business_settings_owner_update on public.business_settings for update to authenticated
  using (public.is_owner()) with check (public.is_owner());

create policy website_content_read  on public.website_content for select to anon, authenticated using (true);
create policy website_content_write on public.website_content for all to authenticated
  using (public.has_permission('manage_content')) with check (public.has_permission('manage_content'));

create policy homepage_banners_read on public.homepage_banners for select to anon, authenticated using (
  (is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at >= now()))
  or public.has_permission('manage_banners')
);
create policy homepage_banners_write on public.homepage_banners for all to authenticated
  using (public.has_permission('manage_banners')) with check (public.has_permission('manage_banners'));

-- newsletter: inserts go through the server route (validated + rate limited); staff can read
create policy newsletter_staff_read on public.newsletter_subscribers for select to authenticated
  using (public.has_permission('manage_customers') or public.is_owner());

create policy audit_logs_owner_read on public.audit_logs for select to authenticated using (public.is_owner());
revoke insert, update, delete on public.audit_logs from anon, authenticated;
revoke insert, update, delete on public.newsletter_subscribers from anon, authenticated;
revoke insert, delete on public.business_settings from anon, authenticated;
