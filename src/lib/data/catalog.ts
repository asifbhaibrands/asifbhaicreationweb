import 'server-only';
import { createSupabasePublic } from '@/lib/supabase/public';
import type { Banner, Category, Collection, ProductImage, ProductVariant, Product } from '@/lib/types';

import { type Sort, SORT_LABELS } from './catalog-shared';
export { type Sort, SORT_LABELS };
export const PAGE_SIZE = 12;

export interface ProductCardData {
  id: string; name: string; slug: string; base_price: number; sale_price: number | null;
  is_new_arrival: boolean; is_best_seller: boolean; rating_avg: number; rating_count: number;
  images: { url: string; alt: string | null }[];
  soldOut: boolean;
  colors: { name: string; hex: string | null }[];
}

export interface ProductFilters {
  categoryIds?: string[]; collectionId?: string; flag?: 'new' | 'best' | 'featured'; q?: string;
  sizes?: string[]; colors?: string[]; minPrice?: number; maxPrice?: number; sort?: Sort; page?: number; pageSize?: number;
}

const CARD_SELECT = (inner: boolean) =>
  `id,name,slug,base_price,sale_price,is_new_arrival,is_best_seller,is_featured,rating_avg,rating_count,published_at,category_id,
   product_images(url,alt_text,sort_order,color),
   product_variants${inner ? '!inner' : ''}(id,size,color,color_hex,stock_quantity,is_active)`;

type CardRow = Pick<Product, 'id' | 'name' | 'slug' | 'base_price' | 'sale_price' | 'is_new_arrival' | 'is_best_seller' | 'rating_avg' | 'rating_count' | 'published_at'> & {
  product_images: Pick<ProductImage, 'url' | 'alt_text' | 'sort_order' | 'color'>[];
  product_variants: Pick<ProductVariant, 'id' | 'size' | 'color' | 'color_hex' | 'stock_quantity' | 'is_active'>[];
};

const eff = (p: { base_price: number; sale_price: number | null }) => Number(p.sale_price ?? p.base_price);

function toCard(r: CardRow): ProductCardData {
  const images = [...(r.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  const variants = (r.product_variants ?? []).filter((v) => v.is_active);
  const seen = new Map<string, string | null>();
  variants.forEach((v) => v.color && !seen.has(v.color) && seen.set(v.color, v.color_hex));
  return {
    id: r.id, name: r.name, slug: r.slug, base_price: Number(r.base_price), sale_price: r.sale_price != null ? Number(r.sale_price) : null,
    is_new_arrival: r.is_new_arrival, is_best_seller: r.is_best_seller, rating_avg: Number(r.rating_avg), rating_count: r.rating_count,
    images: images.slice(0, 2).map((i) => ({ url: i.url, alt: i.alt_text })),
    soldOut: variants.length > 0 && variants.every((v) => v.stock_quantity <= 0),
    colors: [...seen.entries()].map(([name, hex]) => ({ name, hex })),
  };
}

/** Strip characters that have meaning inside a PostgREST filter string. */
const cleanTerm = (s: string) => s.replace(/[%,()*\\:"']/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);

/**
 * Lists published products. Database does the heavy filtering (category/collection/flags/search/size/color);
 * price filtering, sorting and pagination run in memory over at most 1000 rows so "effective price" (sale ?? base) is exact.
 */
export async function listProducts(f: ProductFilters = {}): Promise<{ products: ProductCardData[]; total: number; page: number; pages: number }> {
  const sb = createSupabasePublic();
  const needInner = !!(f.sizes?.length || f.colors?.length);
  let q = sb.from('products').select(CARD_SELECT(needInner)).eq('status', 'published');

  if (f.categoryIds?.length) q = q.in('category_id', f.categoryIds);
  if (f.flag === 'new') q = q.eq('is_new_arrival', true);
  if (f.flag === 'best') q = q.eq('is_best_seller', true);
  if (f.flag === 'featured') q = q.eq('is_featured', true);
  if (f.collectionId) {
    const { data } = await sb.from('product_collections').select('product_id').eq('collection_id', f.collectionId);
    const ids = (data ?? []).map((r) => r.product_id as string);
    if (!ids.length) return { products: [], total: 0, page: 1, pages: 1 };
    q = q.in('id', ids);
  }
  const term = f.q ? cleanTerm(f.q) : '';
  if (term) q = q.or(`name.ilike.%${term}%,description.ilike.%${term}%`);
  if (needInner) {
    q = q.eq('product_variants.is_active', true);
    if (f.sizes?.length) q = q.in('product_variants.size', f.sizes);
    if (f.colors?.length) q = q.in('product_variants.color', f.colors);
  }
  const { data, error } = await q.limit(1000);
  if (error) { console.error('[catalog] listProducts', error.message); return { products: [], total: 0, page: 1, pages: 1 }; }

  let rows = (data as unknown as CardRow[]) ?? [];
  if (f.minPrice != null) rows = rows.filter((r) => eff(r) >= f.minPrice!);
  if (f.maxPrice != null) rows = rows.filter((r) => eff(r) <= f.maxPrice!);

  const sort = f.sort ?? 'newest';
  const time = (r: CardRow) => (r.published_at ? Date.parse(r.published_at) : 0);
  rows.sort((a, b) => {
    switch (sort) {
      case 'price_asc': return eff(a) - eff(b);
      case 'price_desc': return eff(b) - eff(a);
      case 'name': return a.name.localeCompare(b.name);
      case 'popular': return Number(b.is_best_seller) - Number(a.is_best_seller) || b.rating_count - a.rating_count || time(b) - time(a);
      default: return time(b) - time(a);
    }
  });

  const pageSize = f.pageSize ?? PAGE_SIZE;
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, f.page ?? 1), pages);
  return { products: rows.slice((page - 1) * pageSize, page * pageSize).map(toCard), total, page, pages };
}

export async function getHomeProducts(flag: 'new' | 'best' | 'featured', limit = 8) {
  const r = await listProducts({ flag, sort: flag === 'best' ? 'popular' : 'newest', pageSize: limit });
  return r.products;
}

/** Sizes / colours / price bounds available across the published catalogue (for the filter UI). */
export async function getFacets() {
  const { data } = await createSupabasePublic()
    .from('product_variants').select('size,color,color_hex,products!inner(status,base_price,sale_price)')
    .eq('is_active', true).eq('products.status', 'published').limit(3000);
  const sizes = new Set<string>();
  const colors = new Map<string, string | null>();
  let min = Infinity, max = 0;
  for (const v of (data ?? []) as unknown as { size: string | null; color: string | null; color_hex: string | null; products: { base_price: number; sale_price: number | null } | { base_price: number; sale_price: number | null }[] }[]) {
    if (v.size) sizes.add(v.size);
    if (v.color && !colors.has(v.color)) colors.set(v.color, v.color_hex);
    const p = Array.isArray(v.products) ? v.products[0] : v.products;
    if (p) { const e = eff(p); min = Math.min(min, e); max = Math.max(max, e); }
  }
  const order = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];
  const sizeList = [...sizes].sort((a, b) => (order.indexOf(a.toUpperCase()) + 1 || 99) - (order.indexOf(b.toUpperCase()) + 1 || 99) || a.localeCompare(b, undefined, { numeric: true }));
  return {
    sizes: sizeList,
    colors: [...colors.entries()].map(([name, hex]) => ({ name, hex })),
    minPrice: Number.isFinite(min) ? Math.floor(min) : 0,
    maxPrice: Math.ceil(max),
  };
}

export async function getCategories(): Promise<Category[]> {
  const { data } = await createSupabasePublic().from('categories').select('*').eq('is_visible', true).order('sort_order').order('name');
  return (data as Category[]) ?? [];
}
export async function getCategoryBySlug(slug: string) {
  const all = await getCategories();
  const category = all.find((c) => c.slug === slug) ?? null;
  const children = category ? all.filter((c) => c.parent_id === category.id) : [];
  const parent = category?.parent_id ? all.find((c) => c.id === category.parent_id) ?? null : null;
  return { category, children, parent };
}
export async function getCollections(opts: { featured?: boolean } = {}): Promise<Collection[]> {
  let q = createSupabasePublic().from('collections').select('*').eq('is_visible', true);
  if (opts.featured) q = q.eq('is_featured', true);
  const { data } = await q.order('sort_order').order('name');
  return (data as Collection[]) ?? [];
}
export async function getCollectionBySlug(slug: string): Promise<Collection | null> {
  const { data } = await createSupabasePublic().from('collections').select('*').eq('slug', slug).eq('is_visible', true).maybeSingle();
  return (data as Collection) ?? null;
}

export async function getBanners(placement: Banner['placement']): Promise<Banner[]> {
  const now = new Date().toISOString();
  const { data } = await createSupabasePublic().from('homepage_banners').select('*').eq('placement', placement).eq('is_active', true)
    .or(`starts_at.is.null,starts_at.lte.${now}`).or(`ends_at.is.null,ends_at.gte.${now}`).order('sort_order');
  return (data as Banner[]) ?? [];
}

export interface ProductDetail extends Product {
  product_images: ProductImage[];
  product_variants: ProductVariant[];
  categories: { id: string; name: string; slug: string; parent_id: string | null } | null;
}
export async function getProductBySlug(slug: string): Promise<ProductDetail | null> {
  const { data } = await createSupabasePublic().from('products')
    .select('*, product_images(*), product_variants(*), categories(id,name,slug,parent_id)')
    .eq('slug', slug).eq('status', 'published').maybeSingle();
  if (!data) return null;
  const p = data as unknown as ProductDetail;
  p.product_images = [...(p.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  p.product_variants = (p.product_variants ?? []).filter((v) => v.is_active).sort((a, b) => (a.size ?? '').localeCompare(b.size ?? '', undefined, { numeric: true }));
  return p;
}

export async function getRelatedProducts(p: { id: string; category_id: string | null }, limit = 4) {
  if (p.category_id) {
    const r = await listProducts({ categoryIds: [p.category_id], sort: 'popular', pageSize: limit + 1 });
    const list = r.products.filter((x) => x.id !== p.id).slice(0, limit);
    if (list.length) return list;
  }
  return (await listProducts({ flag: 'best', pageSize: limit + 1 })).products.filter((x) => x.id !== p.id).slice(0, limit);
}

export interface ReviewRow { id: string; author_name: string; rating: number; title: string | null; body: string | null; created_at: string; is_verified_purchase: boolean }
export async function getReviews(productId: string): Promise<ReviewRow[]> {
  const { data } = await createSupabasePublic().from('reviews').select('id,author_name,rating,title,body,created_at,is_verified_purchase')
    .eq('product_id', productId).eq('status', 'approved').order('created_at', { ascending: false }).limit(50);
  return (data as ReviewRow[]) ?? [];
}

export async function getSitemapData() {
  const sb = createSupabasePublic();
  const [products, categories, collections] = await Promise.all([
    sb.from('products').select('slug,updated_at').eq('status', 'published').limit(5000),
    sb.from('categories').select('slug,updated_at').eq('is_visible', true),
    sb.from('collections').select('slug,updated_at').eq('is_visible', true),
  ]);
  return { products: products.data ?? [], categories: categories.data ?? [], collections: collections.data ?? [] };
}
