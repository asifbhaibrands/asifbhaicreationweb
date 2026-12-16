import Link from 'next/link';
import { getContent, getSettings } from '@/lib/settings';
import { buildMetadata } from '@/lib/seo';
import { SmartImage } from '@/components/ui/smart-image';

export const revalidate = 300;
type About = { headline?: string; body?: string; image_url?: string; image_alt?: string };

export async function generateMetadata() {
  const [s, c] = await Promise.all([getSettings(), getContent<About>('about')]);
  return buildMetadata({ title: `About ${s.general.business_name}`, description: c?.body?.slice(0, 160) || s.general.description, path: '/about', image: c?.image_url });
}

export default async function AboutPage() {
  const [s, c] = await Promise.all([getSettings(), getContent<About>('about')]);
  const brand = s.general.business_name;
  return (
    <div className="container-page py-10 sm:py-16">
      <div className={`grid gap-10 ${c?.image_url ? 'md:grid-cols-2 md:items-center lg:gap-20' : 'mx-auto max-w-2xl'}`}>
        {c?.image_url && <div className="relative aspect-[4/5] overflow-hidden bg-stone-100"><SmartImage src={c.image_url} alt={c.image_alt || `${brand} boutique`} fill priority sizes="(min-width:768px) 50vw, 100vw" className="object-cover" /></div>}
        <div>
          <p className="eyebrow">About us</p>
          <h1 className="mt-3 font-display text-4xl leading-tight sm:text-6xl">{c?.headline || `About ${brand}`}</h1>
          {c?.body ? <div className="mt-6 space-y-4 whitespace-pre-line text-stone-600">{c.body}</div>
            : <p className="mt-6 text-stone-600">{s.general.description || 'Our story is coming soon. In the meantime, explore the collection or get in touch - we would love to hear from you.'}</p>}
          <div className="mt-8 flex flex-wrap gap-3"><Link href="/shop" className="btn-primary">Shop the collection</Link><Link href="/contact" className="btn-outline">Contact us</Link></div>
        </div>
      </div>
    </div>
  );
}
