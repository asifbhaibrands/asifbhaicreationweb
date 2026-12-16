import { notFound } from 'next/navigation';
import { getSettings } from '@/lib/settings';
import { buildMetadata } from '@/lib/seo';

export const revalidate = 300;
const TITLES = { privacy: 'Privacy policy', terms: 'Terms & conditions', returns: 'Returns & exchanges', refunds: 'Refund policy', shipping: 'Shipping policy' } as const;
type Slug = keyof typeof TITLES;
type Props = { params: Promise<{ slug: string }> };
export const dynamicParams = true;
export const generateStaticParams = () => Object.keys(TITLES).map((slug) => ({ slug }));

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  if (!(slug in TITLES)) return { title: 'Not found', robots: { index: false } };
  const s = await getSettings();
  const body = s.policies[slug as Slug];
  return buildMetadata({ title: TITLES[slug as Slug], description: body?.replace(/\s+/g, ' ').slice(0, 160), path: `/policies/${slug}`, noindex: !body });
}

export default async function PolicyPage({ params }: Props) {
  const { slug } = await params;
  if (!(slug in TITLES)) notFound();
  const s = await getSettings();
  const body = s.policies[slug as Slug];
  if (!body?.trim()) notFound();
  return (
    <article className="container-page max-w-3xl py-10 sm:py-16">
      <h1 className="font-display text-4xl sm:text-5xl">{TITLES[slug as Slug]}</h1>
      <p className="mt-2 text-xs text-stone-400">{s.general.business_name}</p>
      <div className="mt-8 whitespace-pre-line text-[15px] leading-relaxed text-stone-700">{body}</div>
    </article>
  );
}
