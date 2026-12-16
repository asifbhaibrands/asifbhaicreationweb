import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/env';
import { getSitemapData } from '@/lib/data/catalog';
import { getSettings } from '@/lib/settings';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const [d, s] = await Promise.all([getSitemapData().catch(() => ({ products: [], categories: [], collections: [] })), getSettings()]);
  const staticPaths = ['/', '/shop', '/new-arrivals', '/best-sellers', '/collections', '/about', '/contact', '/faq'];
  const policies = (Object.entries(s.policies) as [string, string][]).filter(([, v]) => v?.trim()).map(([k]) => `/policies/${k}`);
  const mod = (v?: string | null) => (v ? new Date(v) : undefined);
  return [
    ...[...staticPaths, ...policies].map((p) => ({ url: `${base}${p === '/' ? '' : p}`, changeFrequency: p === '/' ? ('daily' as const) : ('weekly' as const), priority: p === '/' ? 1 : 0.6 })),
    ...d.categories.map((c) => ({ url: `${base}/category/${c.slug}`, lastModified: mod(c.updated_at), changeFrequency: 'weekly' as const, priority: 0.8 })),
    ...d.collections.map((c) => ({ url: `${base}/collection/${c.slug}`, lastModified: mod(c.updated_at), changeFrequency: 'weekly' as const, priority: 0.7 })),
    ...d.products.map((p) => ({ url: `${base}/product/${p.slug}`, lastModified: mod(p.updated_at), changeFrequency: 'weekly' as const, priority: 0.9 })),
  ];
}
