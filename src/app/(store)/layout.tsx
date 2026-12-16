import { getSettings, getContent } from '@/lib/settings';
import { getCategories, getCollections } from '@/lib/data/catalog';
import { absoluteUrl, jsonLd } from '@/lib/seo';
import { StoreProviders } from '@/components/store/providers';
import { SiteHeader } from '@/components/store/site-header';
import { SiteFooter } from '@/components/store/site-footer';
import { AnnouncementBar, type AnnouncementMessage } from '@/components/store/announcement-bar';
import { CartDrawer } from '@/components/store/cart-drawer';
import { WhatsAppButton } from '@/components/store/whatsapp-button';
import { MaintenanceGate } from '@/components/store/maintenance-gate';
import { ChatWidget } from '@/components/chat/chat-widget';

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const [s, categories, collections, announcement, footer, newsletter] = await Promise.all([
    getSettings(), getCategories(), getCollections(),
    getContent<{ enabled?: boolean; messages?: AnnouncementMessage[] }>('announcement'),
    getContent<{ tagline?: string; copyright?: string }>('footer'),
    getContent<{ enabled?: boolean; headline?: string; body?: string }>('newsletter'),
  ]);
  const brand = s.general.business_name || 'Asif Bhai Creation';
  const money = { currency: s.store.currency, locale: s.store.currency_locale, display: s.store.currency_display };
  const messages = announcement?.enabled ? (announcement.messages ?? []).filter((m) => m?.text) : [];

  const sameAs = [s.social.instagram, s.social.facebook, s.social.tiktok, s.social.pinterest, s.social.youtube, ...(s.seo.organization_same_as ?? [])].filter(Boolean);
  const org = {
    '@context': 'https://schema.org', '@type': 'Organization', name: s.seo.organization_name || brand, url: absoluteUrl('/'),
    logo: absoluteUrl(s.branding.logo_url || '/brand/asif_bhai_creation_logo.png'),
    ...(s.general.email && { email: s.general.email }), ...(s.general.phone && { telephone: s.general.phone }),
    ...(sameAs.length && { sameAs }),
    ...(s.address.city && { address: { '@type': 'PostalAddress', streetAddress: s.address.address_line, addressLocality: s.address.city, addressRegion: s.address.province, postalCode: s.address.postal_code, addressCountry: s.address.country } }),
  };
  const website = {
    '@context': 'https://schema.org', '@type': 'WebSite', name: brand, url: absoluteUrl('/'),
    potentialAction: { '@type': 'SearchAction', target: `${absoluteUrl('/search')}?q={search_term_string}`, 'query-input': 'required name=search_term_string' },
  };

  return (
    <StoreProviders money={money}>
      <MaintenanceGate enabled={s.store.maintenance_mode || !s.store.store_available} brand={brand}>
        <a href="#main" className="sr-only z-[300] bg-ink px-4 py-2 text-paper focus:not-sr-only focus:fixed focus:left-2 focus:top-2">Skip to content</a>
        <AnnouncementBar messages={messages} />
        <SiteHeader
          logoUrl={s.branding.logo_url || '/brand/logo-565.png'} brand={brand}
          categories={categories.map(({ id, name, slug, parent_id }) => ({ id, name, slug, parent_id }))}
          collections={collections.map(({ name, slug }) => ({ name, slug }))}
        />
        <main id="main" tabIndex={-1} className="outline-none">{children}</main>
        <SiteFooter
          s={s} tagline={footer?.tagline || s.general.description} copyright={footer?.copyright}
          newsletterEnabled={newsletter?.enabled !== false} newsletterHeadline={newsletter?.headline} newsletterBody={newsletter?.body}
          categories={categories.filter((c) => !c.parent_id).map(({ name, slug }) => ({ name, slug }))}
        />
        <CartDrawer />
        <WhatsAppButton number={s.general.whatsapp} brand={brand} />
        <ChatWidget />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(org) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(website) }} />
      </MaintenanceGate>
    </StoreProviders>
  );
}
