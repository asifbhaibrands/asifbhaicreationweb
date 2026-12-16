import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getSettings } from '@/lib/settings';
import { listProducts, getFacets, getCategoryBySlug } from '@/lib/data/catalog';
import { parseShopParams, listingMetadata } from '@/lib/data/shop-params';
import { Listing, paramsForLinks } from '@/components/store/listing';
import { absoluteUrl, jsonLd } from '@/lib/seo';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function load(slug: string, sp: Record<string, string | string[] | undefined>) {
  const { category, children, parent } = await getCategoryBySlug(slug);
  if (!category) return null;
  const p = parseShopParams(sp);
  const r = await listProducts({ ...p.filters, categoryIds: [category.id, ...children.map((c) => c.id)] });
  return { category, children, parent, p, r };
}

export async function generateMetadata({ params, searchParams }: Props) {
  const d = await load((await params).slug, await searchParams);
  if (!d) return { title: 'Category not found', robots: { index: false } };
  return listingMetadata({
    title: d.category.seo_title || `${d.category.name} - Shop online`, description: d.category.seo_description || d.category.description,
    path: `/category/${d.category.slug}`, page: d.r.page, pages: d.r.pages, filtered: d.p.filtered, image: d.category.image_url,
  });
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const d = await load(slug, await searchParams);
  if (!d) notFound();
  const [s, facets] = await Promise.all([getSettings(), getFacets()]);
  const money = { currency: s.store.currency, locale: s.store.currency_locale, display: s.store.currency_display };
  const crumbs = [{ name: 'Home', href: '/' }, { name: 'Shop', href: '/shop' }, ...(d.parent ? [{ name: d.parent.name, href: `/category/${d.parent.slug}` }] : []), { name: d.category.name }];
  const ld = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: absoluteUrl(c.href ?? `/category/${d.category.slug}`) })),
  };
  return (
    <>
      <Listing
        h1={d.category.name} intro={d.category.description} crumbs={crumbs} {...d.r} basePath={`/category/${d.category.slug}`}
        params={paramsForLinks(d.p.raw)} facets={facets} money={money}
        heading={d.children.length > 0 && (
          <ul className="mt-5 flex flex-wrap gap-2">
            {d.children.map((c) => <li key={c.id}><Link href={`/category/${c.slug}`} className="inline-block border border-stone-300 px-4 py-2 text-[12px] uppercase tracking-wider2 hover:border-ink">{c.name}</Link></li>)}
          </ul>
        )}
      />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
    </>
  );
}
