import Link from 'next/link';
import { requirePageOwner } from '@/lib/auth/guards';
import { getSettings } from '@/lib/settings';
import { onlinePaymentsAvailable } from '@/lib/payments';
import { isCloudinaryConfigured } from '@/lib/cloudinary';
import { aiEnv } from '@/lib/env';
import { cn } from '@/lib/format';
import { PageHeader } from '@/components/admin/page-header';
import { Badge } from '@/components/ui/feedback';
import { AddressForm, BrandingForm, GeneralForm, PoliciesForm, SeoForm, SocialForm, StoreForm } from '@/components/admin/settings/settings-forms';

export const metadata = { title: 'Business settings' };

const TABS = [
  ['general', 'General'], ['address', 'Boutique location'], ['branding', 'Branding'], ['social', 'Social'], ['store', 'Store'], ['policies', 'Policies'], ['seo', 'SEO'],
] as const;

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePageOwner();
  const sp = await searchParams;
  const tab = TABS.find(([k]) => k === sp.tab)?.[0] ?? 'general';
  const s = await getSettings();
  const integrations: [string, boolean][] = [
    ['Cloudinary images', isCloudinaryConfigured()],
    ['AI assistant', aiEnv() !== null],
    ['Payment provider', onlinePaymentsAvailable()],
    ['Google Analytics ID', !!process.env.NEXT_PUBLIC_GA_ID],
    ['Search Console verification', !!process.env.GOOGLE_SITE_VERIFICATION],
  ];

  return (
    <>
      <PageHeader title="Business settings" description="Everything customers see about your business. Changes apply across the whole website." />
      <nav className="mb-5 flex gap-1 overflow-x-auto border-b border-stone-200" aria-label="Settings sections">
        {TABS.map(([k, label]) => (
          <Link key={k} href={`/admin/settings?tab=${k}`} className={cn('whitespace-nowrap border-b-2 px-3 py-2.5 text-xs uppercase tracking-wider2', k === tab ? 'border-ink text-ink' : 'border-transparent text-stone-500 hover:text-ink')}>{label}</Link>
        ))}
      </nav>
      {tab === 'general' && <GeneralForm initial={s.general} />}
      {tab === 'address' && <AddressForm initial={s.address} />}
      {tab === 'branding' && <BrandingForm initial={s.branding} />}
      {tab === 'social' && <SocialForm initial={s.social} />}
      {tab === 'store' && <StoreForm initial={s.store} onlineAvailable={onlinePaymentsAvailable()} />}
      {tab === 'policies' && <PoliciesForm initial={s.policies} />}
      {tab === 'seo' && <SeoForm initial={s.seo} />}

      <section className="admin-card mt-8 p-4 sm:p-6">
        <h2 className="font-sans text-sm font-medium uppercase tracking-wider2">Integrations (read-only)</h2>
        <p className="mt-1 text-xs text-stone-500">These are configured with server environment variables on your host, never in this dashboard. Only whether each is set is shown.</p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {integrations.map(([name, ok]) => (
            <li key={name} className="flex items-center justify-between border border-stone-200 px-3 py-2 text-sm">{name}<Badge tone={ok ? 'success' : 'warning'}>{ok ? 'Connected' : 'Not set'}</Badge></li>
          ))}
        </ul>
      </section>
    </>
  );
}
