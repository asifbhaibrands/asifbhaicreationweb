import Link from 'next/link';
import { SmartImage } from '@/components/ui/smart-image';
import { NewsletterForm } from './newsletter-form';
import { boutiqueLocation } from '@/lib/location';
import type { BusinessSettings } from '@/lib/types';

const SOCIAL: { key: 'instagram' | 'facebook' | 'tiktok' | 'pinterest' | 'youtube'; label: string }[] = [
  { key: 'instagram', label: 'Instagram' }, { key: 'facebook', label: 'Facebook' }, { key: 'tiktok', label: 'TikTok' },
  { key: 'pinterest', label: 'Pinterest' }, { key: 'youtube', label: 'YouTube' },
];

export function SiteFooter({ s, tagline, newsletterEnabled, newsletterHeadline, newsletterBody, copyright, categories }: {
  s: BusinessSettings; tagline?: string; newsletterEnabled: boolean; newsletterHeadline?: string; newsletterBody?: string; copyright?: string;
  categories: { name: string; slug: string }[];
}) {
  const brand = s.general.business_name;
  const social = SOCIAL.filter((x) => s.social[x.key]).map((x) => ({ label: x.label, url: s.social[x.key] }))
    .concat((s.social.other ?? []).filter((o) => o.url).map((o) => ({ label: o.label || 'Social', url: o.url })));
  const policies = [
    ['Shipping', 'shipping', s.policies.shipping], ['Returns', 'returns', s.policies.returns], ['Refunds', 'refunds', s.policies.refunds],
    ['Privacy', 'privacy', s.policies.privacy], ['Terms', 'terms', s.policies.terms],
  ] as const;
  const location = boutiqueLocation(s.address);
  return (
    <footer className="mt-24 border-t border-stone-200 bg-paper">
      {newsletterEnabled && (
        <div className="border-b border-stone-200">
          <div className="container-page grid gap-6 py-12 md:grid-cols-2 md:items-end">
            <div>
              <h2 className="font-display text-3xl sm:text-4xl">{newsletterHeadline || 'Join our newsletter'}</h2>
              {newsletterBody && <p className="mt-2 max-w-md text-sm text-stone-500">{newsletterBody}</p>}
            </div>
            <NewsletterForm source="footer" />
          </div>
        </div>
      )}
      <div className="container-page grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <SmartImage src={s.branding.footer_logo_url || s.branding.logo_url} alt={brand} width={565} height={295} sizes="160px" className="h-20 w-auto" />
          {tagline && <p className="mt-4 max-w-xs text-sm text-stone-500">{tagline}</p>}
        </div>
        <nav aria-label="Shop">
          <p className="eyebrow mb-4 !text-ink">Shop</p>
          <ul className="space-y-2.5 text-sm text-stone-600">
            <li><Link href="/new-arrivals" className="hover:text-ink">New arrivals</Link></li>
            <li><Link href="/best-sellers" className="hover:text-ink">Best sellers</Link></li>
            <li><Link href="/collections" className="hover:text-ink">Collections</Link></li>
            {categories.slice(0, 6).map((c) => <li key={c.slug}><Link href={`/category/${c.slug}`} className="hover:text-ink">{c.name}</Link></li>)}
          </ul>
        </nav>
        <nav aria-label="Help">
          <p className="eyebrow mb-4 !text-ink">Help</p>
          <ul className="space-y-2.5 text-sm text-stone-600">
            <li><Link href="/track" className="hover:text-ink">Track an order</Link></li>
            <li><Link href="/faq" className="hover:text-ink">FAQ</Link></li>
            <li><Link href="/contact" className="hover:text-ink">Contact</Link></li>
            <li><Link href="/about" className="hover:text-ink">About us</Link></li>
            {policies.filter(([, , body]) => body).map(([label, slug]) => <li key={slug}><Link href={`/policies/${slug}`} className="hover:text-ink">{label}</Link></li>)}
          </ul>
        </nav>
        <div>
          <p className="eyebrow mb-4 !text-ink">Visit & follow</p>
          <address className="space-y-1.5 text-sm not-italic text-stone-600">
            {location.text && <p>{location.text}</p>}
            {location.mapUrl && <p><a className="link-underline" href={location.mapUrl} target="_blank" rel="noopener noreferrer">View on Map</a></p>}
            {s.general.phone && <p><a className="hover:text-ink" href={`tel:${s.general.phone.replace(/\s/g, '')}`}>{s.general.phone}</a></p>}
            {s.general.email && <p><a className="hover:text-ink" href={`mailto:${s.general.email}`}>{s.general.email}</a></p>}
          </address>
          {social.length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm">
              {social.map((x) => <li key={x.label}><a href={x.url} target="_blank" rel="noopener noreferrer" className="link-underline">{x.label}</a></li>)}
            </ul>
          )}
        </div>
      </div>
      <div className="border-t border-stone-200">
        <div className="container-page flex flex-col gap-2 py-5 text-[11px] uppercase tracking-wider2 text-stone-500 sm:flex-row sm:justify-between">
          <p>{copyright || `© ${new Date().getFullYear()} ${brand}. All rights reserved.`}</p>
          <p>{s.address.country}</p>
        </div>
      </div>
    </footer>
  );
}
