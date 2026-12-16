import Link from 'next/link';
import { getContent } from '@/lib/settings';
import { buildMetadata, jsonLd } from '@/lib/seo';

export const revalidate = 300;
type Faq = { items?: { question?: string; answer?: string; q?: string; a?: string }[]; headline?: string };

export const generateMetadata = () => buildMetadata({ title: 'Frequently asked questions', description: 'Answers about orders, delivery, returns and payments.', path: '/faq' });

export default async function FaqPage() {
  const c = await getContent<Faq>('faq');
  const items = (c?.items ?? []).map((i) => ({ q: i.question ?? i.q ?? '', a: i.answer ?? i.a ?? '' })).filter((i) => i.q && i.a);
  const ld = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items.map((i) => ({ '@type': 'Question', name: i.q, acceptedAnswer: { '@type': 'Answer', text: i.a } })) };
  return (
    <div className="container-page max-w-3xl py-10 sm:py-16">
      <h1 className="font-display text-4xl sm:text-6xl">{c?.headline || 'Frequently asked questions'}</h1>
      {items.length === 0 ? (
        <p className="mt-8 text-sm text-stone-600">We are still putting our answers together. For anything urgent, please <Link href="/contact" className="underline">contact us</Link>.</p>
      ) : (
        <div className="mt-10 divide-y divide-stone-200 border-y border-stone-200">
          {items.map((i, n) => (
            <details key={n} className="group py-5"><summary className="cursor-pointer list-none text-[15px] font-medium">{i.q}</summary><p className="mt-3 whitespace-pre-line text-sm text-stone-600">{i.a}</p></details>
          ))}
        </div>
      )}
      {items.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />}
    </div>
  );
}
