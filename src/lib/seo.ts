import 'server-only';
import type { Metadata } from 'next';
import { siteUrl } from '@/lib/env';
import { getSettings } from '@/lib/settings';
import { optimizeImage } from '@/lib/image';

/** Full http(s) URLs (e.g. Cloudinary images) pass through unchanged; site paths are prefixed with the site URL. */
export const absoluteUrl = (path = '/') => {
  if (/^https?:\/\//i.test(path)) return path;
  return `${siteUrl()}${path.startsWith('/') ? path : `/${path}`}`;
};

interface BuildMetaInput {
  title?: string | null;
  description?: string | null;
  path: string;                 // canonical path, e.g. /product/red-lehenga
  image?: string | null;
  noindex?: boolean;
  type?: 'website' | 'article';
}

/** Central metadata builder: title, description, canonical, Open Graph, Twitter. Falls back to Business Settings > SEO. */
export async function buildMetadata(input: BuildMetaInput): Promise<Metadata> {
  const s = await getSettings();
  const brand = s.general.business_name || s.seo.organization_name;
  const title = input.title?.trim() || s.seo.default_title;
  const description = (input.description?.trim() || s.seo.default_description || s.general.description || '').slice(0, 300);
  const rawImage = input.image || s.seo.og_image_url || s.branding.logo_url;
  const image = rawImage ? absoluteUrl(optimizeImage(rawImage, { width: 1200, height: 630, crop: 'fill' })) : undefined;
  const canonical = absoluteUrl(input.path);
  return {
    title,
    description,
    alternates: { canonical },
    robots: input.noindex ? { index: false, follow: false } : { index: true, follow: true },
    openGraph: { type: input.type ?? 'website', url: canonical, siteName: brand, title, description, images: image ? [{ url: image, width: 1200, height: 630 }] : undefined },
    twitter: { card: image ? 'summary_large_image' : 'summary', title, description, images: image ? [image] : undefined },
  };
}

/** Safe JSON-LD serialisation (escapes `<` so content cannot break out of the script tag). */
export function jsonLd(data: unknown) {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
