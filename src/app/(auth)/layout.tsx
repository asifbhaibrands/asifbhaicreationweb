import Link from 'next/link';
import { getSettings } from '@/lib/settings';
import { SmartImage } from '@/components/ui/smart-image';

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const s = await getSettings();
  const brand = s.general.business_name;
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <a href="#main" className="sr-only z-[300] bg-ink px-4 py-2 text-paper focus:not-sr-only focus:fixed focus:left-2 focus:top-2">Skip to content</a>
      <header className="border-b border-stone-200">
        <div className="container-page flex h-[72px] items-center justify-between">
          <Link href="/" aria-label={`${brand} - home`}>
            <SmartImage src={s.branding.logo_url || '/brand/logo-565.png'} alt={brand} width={565} height={295} sizes="120px" className="h-11 w-auto" />
          </Link>
          <Link href="/shop" className="text-[12px] uppercase tracking-wider2 link-underline">Continue shopping</Link>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="container-page flex flex-1 items-start justify-center py-12 outline-none sm:py-20">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
