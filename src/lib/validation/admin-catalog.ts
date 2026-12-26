import { z } from 'zod';
import { isGoogleMapsUrl } from '../location';
import { PERMISSIONS } from '@/lib/auth/permissions';

/** Server-side validation for catalogue / content / settings / staff admin actions. */

const ASSET_PREFIX = 'asif-bhai-creation/';

const round2 = (n: number) => Math.round(n * 100) / 100;
export const money = z.union([z.string(), z.number()]).pipe(z.coerce.number({ invalid_type_error: 'Enter a number' }).finite().min(0, 'Must be 0 or more').max(100_000_000).transform(round2));
export const slugSchema = z
  .string().trim().toLowerCase().min(1, 'Slug is required').max(120)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens');

const text = (max: number) =>
  z.string().trim().max(max).nullish().transform((v) => (v ? v : null));
const requiredText = (max: number, msg = 'Required') => z.string().trim().min(1, msg).max(max);
const keywords = z.array(z.string().trim().min(1).max(60)).max(30).default([]).transform((a) => [...new Set(a.map((k) => k.toLowerCase()))]);
const uuid = z.string().uuid();

/** Images are either hosted in our Cloudinary folder or bundled with the app (/seed, /brand). */
export const imageSchema = z.object({
  url: z.string().trim().max(1000).refine((u) => /^https:\/\/res\.cloudinary\.com\//.test(u) || /^\/(seed|brand)\/[\w./-]+$/.test(u), 'Image must be uploaded through the uploader'),
  public_id: z.string().max(300).nullish().transform((v) => v || null).refine((v) => v === null || v.startsWith(ASSET_PREFIX), 'Invalid asset id'),
  alt_text: text(200),
  color: text(40).optional(),
});
export type ImageInput = z.input<typeof imageSchema>;

/** Link target: site-relative path or https URL. Blocks javascript:, data: etc. */
export const linkUrl = z.string().trim().max(500).refine((u) => u === '' || /^\/(?!\/)[^\s]*$/.test(u) || /^https:\/\/[^\s]+$/.test(u), 'Use a path like /shop or an https:// link');
const httpsUrlOrEmpty = z.string().trim().max(500).refine((u) => u === '' || /^https:\/\/[^\s]+$/.test(u), 'Must start with https://');

// ------------------------------------------------------------------ products
const looseNum = z.union([z.string(), z.number()]);
export const variantSchema = z.object({
  id: uuid.optional(),
  sku: z.string().trim().min(1, 'SKU required').max(64).regex(/^[A-Za-z0-9._-]+$/, 'Letters, numbers, . _ - only'),
  size: text(30),
  color: text(40),
  color_hex: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Use #RRGGBB').nullish().or(z.literal('')).transform((v) => v || null),
  price_override: z.preprocess((v) => (v === '' || v === null || v === undefined ? null : v), money.nullable()),
  stock_quantity: looseNum.pipe(z.coerce.number().int('Whole numbers only').min(0).max(1_000_000)),
  /** stock when the form was loaded; stock changes are applied as a delta so concurrent sales are not overwritten */
  original_stock: looseNum.pipe(z.coerce.number().int().min(0).max(1_000_000)).optional(),
  low_stock_threshold: looseNum.pipe(z.coerce.number().int().min(0).max(1000)).default(3),
  is_active: z.boolean().default(true),
});

export const productSchema = z
  .object({
    id: uuid.optional(),
    name: requiredText(160, 'Name is required'),
    slug: slugSchema,
    description: text(8000),
    details: text(4000),
    category_id: uuid.nullish().transform((v) => v ?? null),
    collection_ids: z.array(uuid).max(50).default([]),
    base_price: money,
    sale_price: z.preprocess((v) => (v === '' || v === null || v === undefined ? null : v), money.nullable()),
    sku: text(64),
    status: z.enum(['draft', 'published', 'archived']),
    is_new_arrival: z.boolean().default(false),
    is_best_seller: z.boolean().default(false),
    is_featured: z.boolean().default(false),
    size_guide: text(6000),
    seo_title: text(70),
    seo_description: text(200),
    keywords,
    images: z.array(imageSchema).max(12).default([]),
    variants: z.array(variantSchema).max(200).default([]),
  })
  .superRefine((p, ctx) => {
    if (p.sale_price !== null && p.sale_price >= p.base_price) {
      ctx.addIssue({ code: 'custom', path: ['sale_price'], message: 'Sale price must be lower than the regular price' });
    }
    const skus = new Set<string>();
    const combos = new Set<string>();
    for (const v of p.variants) {
      const k = v.sku.toLowerCase();
      if (skus.has(k)) ctx.addIssue({ code: 'custom', path: ['variants'], message: `Duplicate variant SKU: ${v.sku}` });
      skus.add(k);
      const c = `${(v.size ?? '').toLowerCase()}|${(v.color ?? '').toLowerCase()}`;
      if (combos.has(c)) ctx.addIssue({ code: 'custom', path: ['variants'], message: `Duplicate size/colour combination: ${v.size ?? '—'} / ${v.color ?? '—'}` });
      combos.add(c);
      if (v.price_override !== null && v.price_override <= 0) ctx.addIssue({ code: 'custom', path: ['variants'], message: 'Variant price must be greater than 0' });
    }
    if (p.status === 'published' && !p.variants.some((v) => v.is_active)) {
      ctx.addIssue({ code: 'custom', path: ['status'], message: 'Add at least one active variant (size/colour with stock) before publishing' });
    }
    if (p.status === 'published' && p.base_price <= 0) {
      ctx.addIssue({ code: 'custom', path: ['base_price'], message: 'Set a price before publishing' });
    }
  });
export type ProductInput = z.input<typeof productSchema>;

// ------------------------------------------------------------------ categories / collections
export const categorySchema = z.object({
  id: uuid.optional(),
  name: requiredText(120, 'Name is required'),
  slug: slugSchema,
  parent_id: uuid.nullish().transform((v) => v ?? null),
  description: text(4000),
  image: imageSchema.nullish().transform((v) => v ?? null),
  seo_title: text(70),
  seo_description: text(200),
  keywords,
  sort_order: z.coerce.number().int().min(-9999).max(9999).default(0),
  is_visible: z.boolean().default(true),
});

export const collectionSchema = z.object({
  id: uuid.optional(),
  name: requiredText(120, 'Name is required'),
  slug: slugSchema,
  description: text(4000),
  banner: imageSchema.nullish().transform((v) => v ?? null),
  seo_title: text(70),
  seo_description: text(200),
  keywords,
  sort_order: z.coerce.number().int().min(-9999).max(9999).default(0),
  is_featured: z.boolean().default(false),
  is_visible: z.boolean().default(true),
  product_ids: z.array(uuid).max(1000).default([]),
});

// ------------------------------------------------------------------ banners
export const PLACEMENT_LABELS = { hero: 'Hero (top of homepage)', promo: 'Promotional section', editorial: 'Editorial block', category_strip: 'Category strip' } as const;
const dateOrNull = z.string().trim().nullish().transform((v) => (v ? v : null)).refine((v) => v === null || !Number.isNaN(Date.parse(v)), 'Invalid date');
export const bannerSchema = z
  .object({
    id: uuid.optional(),
    placement: z.enum(['hero', 'promo', 'editorial', 'category_strip']),
    eyebrow: text(80),
    title: text(160),
    subtitle: text(400),
    cta_label: text(40),
    cta_url: linkUrl.transform((v) => v || null),
    image: imageSchema.nullish().transform((v) => v ?? null),
    mobile_image: imageSchema.nullish().transform((v) => v ?? null),
    text_theme: z.enum(['light', 'dark']).default('light'),
    sort_order: z.coerce.number().int().min(-9999).max(9999).default(0),
    is_active: z.boolean().default(true),
    starts_at: dateOrNull,
    ends_at: dateOrNull,
  })
  .superRefine((b, ctx) => {
    // the hero is text on a solid black background, so it needs a title rather than an image
    if (b.placement === 'hero' && !b.title) ctx.addIssue({ code: 'custom', path: ['title'], message: 'Add a title' });
    if (b.placement !== 'hero' && !b.image) ctx.addIssue({ code: 'custom', path: ['image'], message: 'Upload a banner image' });
    if (b.cta_label && !b.cta_url) ctx.addIssue({ code: 'custom', path: ['cta_url'], message: 'Add a link for the button' });
    if (b.starts_at && b.ends_at && Date.parse(b.ends_at) <= Date.parse(b.starts_at)) ctx.addIssue({ code: 'custom', path: ['ends_at'], message: 'End must be after start' });
  });

// ------------------------------------------------------------------ website content (one schema per key)
const s = (max: number) => z.string().trim().max(max).default('');
export const CONTENT_SCHEMAS = {
  'home.sections': z.object({
    new_arrivals_title: s(80), new_arrivals_subtitle: s(200), best_sellers_title: s(80), best_sellers_subtitle: s(200),
    collections_title: s(80), categories_title: s(80), editorial_title: s(120), editorial_body: s(1500), social_title: s(80),
  }),
  about: z.object({ headline: s(160), body: s(12000), image_url: s(1000).refine((u) => u === '' || /^https:\/\/res\.cloudinary\.com\//.test(u) || u.startsWith('/'), 'Invalid image'), image_public_id: s(300), image_alt: s(200) }),
  contact: z.object({ headline: s(160), intro: s(2000), hours: s(500), map_embed_url: httpsUrlOrEmpty }),
  faq: z.object({ items: z.array(z.object({ question: requiredText(300), answer: requiredText(3000) })).max(60).default([]) }),
  footer: z.object({
    tagline: s(300), copyright: s(200),
    columns: z.array(z.object({ title: requiredText(60), links: z.array(z.object({ label: requiredText(60), url: linkUrl.refine((u) => u !== '', 'Link required') })).max(12) })).max(4).default([]),
  }),
  newsletter: z.object({ enabled: z.boolean().default(true), headline: s(120), body: s(400), button_label: s(30) }),
  announcement: z.object({ enabled: z.boolean().default(false), messages: z.array(z.string().trim().min(1).max(160)).max(6).default([]) }),
  size_guide: z.object({ body: s(8000) }),
} as const;
export type ContentKey = keyof typeof CONTENT_SCHEMAS;
export const CONTENT_KEYS = Object.keys(CONTENT_SCHEMAS) as ContentKey[];

// ------------------------------------------------------------------ business settings (one schema per jsonb column)
const emailOrEmpty = z.string().trim().max(200).refine((v) => v === '' || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), 'Invalid email');
const phoneOrEmpty = z.string().trim().max(30).refine((v) => v === '' || /^[+\d][\d\s()-]{5,}$/.test(v), 'Invalid phone number');
const imgUrl = z.string().trim().max(1000).refine((u) => u === '' || /^https:\/\/res\.cloudinary\.com\//.test(u) || /^\/(seed|brand)\//.test(u), 'Invalid image');
const assetId = z.string().trim().max(300).refine((v) => v === '' || v.startsWith(ASSET_PREFIX), 'Invalid asset id');
const hexColor = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Use #RRGGBB');

const coordinate = (limit: number) =>
  z.preprocess(
    (v) => (v === null || v === undefined || String(v).trim() === '' ? null : Number(v)),
    z.number({ invalid_type_error: 'Must be a number' }).min(-limit, `Must be between -${limit} and ${limit}`).max(limit, `Must be between -${limit} and ${limit}`).nullable(),
  );

export const SETTINGS_SCHEMAS = {
  general: z.object({
    business_name: requiredText(120), boutique_name: requiredText(120), description: s(500),
    email: emailOrEmpty, phone: phoneOrEmpty, whatsapp: phoneOrEmpty,
  }),
  address: z.object({
    country: s(80), province: s(80), city: s(80), address_line: s(300), postal_code: s(20),
    google_maps_url: s(1000).refine((u) => u === '' || isGoogleMapsUrl(u), 'Paste a Google Maps link starting with https://'),
    latitude: coordinate(90), longitude: coordinate(180),
  }).superRefine((a, ctx) => {
    if ((a.latitude === null) !== (a.longitude === null)) {
      ctx.addIssue({ code: 'custom', path: [a.latitude === null ? 'latitude' : 'longitude'], message: 'Enter both latitude and longitude, or neither' });
    }
  }),
  branding: z.object({
    logo_url: imgUrl, logo_public_id: assetId, footer_logo_url: imgUrl, footer_logo_public_id: assetId,
    favicon_url: imgUrl, favicon_public_id: assetId, primary_color: hexColor, accent_color: hexColor,
  }),
  social: z.object({
    instagram: httpsUrlOrEmpty, facebook: httpsUrlOrEmpty, tiktok: httpsUrlOrEmpty, pinterest: httpsUrlOrEmpty, youtube: httpsUrlOrEmpty,
    other: z.array(z.object({ label: requiredText(40), url: httpsUrlOrEmpty.refine((u) => u !== '', 'Link required') })).max(8).default([]),
  }),
  store: z.object({
    currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, 'Use a 3-letter code such as PKR'),
    currency_locale: z.string().trim().regex(/^[a-z]{2,3}(-[A-Z]{2})?$/, 'Use a locale like en-PK'),
    currency_display: z.enum(['symbol', 'code', 'narrowSymbol']),
    default_shipping: money,
    free_shipping_threshold: z.preprocess((v) => (v === '' || v === null || v === undefined ? null : v), money.nullable()),
    store_available: z.boolean(), maintenance_mode: z.boolean(),
    cod_enabled: z.boolean(), online_payment_enabled: z.boolean(), online_payment_label: requiredText(40),
    auto_confirm_cod: z.boolean(), low_stock_default: z.coerce.number().int().min(0).max(1000),
  }),
  policies: z.object({ privacy: s(30000), terms: s(30000), returns: s(30000), refunds: s(30000), shipping: s(30000) }),
  seo: z.object({
    default_title: requiredText(70), default_description: s(200), og_image_url: imgUrl, organization_name: requiredText(120),
    organization_same_as: z.array(httpsUrlOrEmpty.refine((u) => u !== '', 'Link required')).max(10).default([]),
  }),
} as const;
export type SettingsSection = keyof typeof SETTINGS_SCHEMAS;
export const SETTINGS_SECTIONS = Object.keys(SETTINGS_SCHEMAS) as SettingsSection[];

// ------------------------------------------------------------------ staff
const permissionEnum = z.enum(PERMISSIONS);
export const roleSchema = z.object({
  id: uuid.optional(),
  name: requiredText(60, 'Role name is required'),
  description: text(300),
  permissions: z.array(permissionEnum).max(PERMISSIONS.length).default([]).transform((a) => [...new Set(a)]),
});

export const inviteStaffSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email').max(200),
  full_name: requiredText(120, 'Name is required'),
  staff_role_id: uuid.nullish().transform((v) => v ?? null),
  extra_permissions: z.array(permissionEnum).default([]).transform((a) => [...new Set(a)]),
  mode: z.enum(['invite', 'password']),
  convert_existing: z.boolean().default(false),
});

export const updateStaffSchema = z.object({
  user_id: uuid,
  staff_role_id: uuid.nullish().transform((v) => v ?? null),
  extra_permissions: z.array(permissionEnum).default([]).transform((a) => [...new Set(a)]),
  denied_permissions: z.array(permissionEnum).default([]).transform((a) => [...new Set(a)]),
  is_active: z.boolean(),
});
