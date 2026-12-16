import 'server-only';
import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/seo';
import { PAGE_SIZE, type ProductFilters, type Sort, SORT_LABELS } from './catalog';

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const many = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? v.split(',') : []).map((s) => s.trim()).filter(Boolean).slice(0, 12);
const num = (v: string | undefined) => { const n = Number(v); return v && Number.isFinite(n) && n >= 0 ? n : undefined; };

export interface ParsedShopParams {
  filters: Pick<ProductFilters, 'sizes' | 'colors' | 'minPrice' | 'maxPrice' | 'sort' | 'page' | 'pageSize' | 'q'>;
  /** true when a filter (not just sort/page) is active -> noindex + canonical to the unfiltered URL */
  filtered: boolean;
  raw: { size: string[]; color: string[]; min?: string; max?: string; sort: Sort; q?: string };
}

export function parseShopParams(sp: SP): ParsedShopParams {
  const sizes = many(sp.size), colors = many(sp.color);
  const min = one(sp.min), max = one(sp.max);
  const sortRaw = one(sp.sort) as Sort | undefined;
  const sort: Sort = sortRaw && sortRaw in SORT_LABELS ? sortRaw : 'newest';
  const page = Math.max(1, Math.floor(Number(one(sp.page))) || 1);
  const q = one(sp.q)?.slice(0, 80);
  return {
    filters: { sizes, colors, minPrice: num(min), maxPrice: num(max), sort, page, pageSize: PAGE_SIZE, q },
    filtered: sizes.length > 0 || colors.length > 0 || min != null || max != null || sort !== 'newest',
    raw: { size: sizes, color: colors, min, max, sort, q },
  };
}

/** Metadata for listing pages: canonical to the base path (+page), rel prev/next, noindex for filtered/sorted views. */
export async function listingMetadata(o: {
  title: string; description?: string | null; path: string; page: number; pages: number; filtered: boolean; image?: string | null; noindex?: boolean;
}): Promise<Metadata> {
  const withPage = (p: number) => (p > 1 ? `${o.path}?page=${p}` : o.path);
  const m = await buildMetadata({
    title: o.page > 1 ? `${o.title} - Page ${o.page}` : o.title, description: o.description, path: withPage(o.page), image: o.image, noindex: o.noindex || o.filtered,
  });
  return {
    ...m,
    pagination: {
      previous: o.page > 1 ? withPage(o.page - 1) : undefined,
      next: o.page < o.pages ? withPage(o.page + 1) : undefined,
    },
  };
}
