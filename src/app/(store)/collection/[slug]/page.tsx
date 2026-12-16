import { notFound } from 'next/navigation';
import { getSettings } from '@/lib/settings';
import { listProducts, getFacets, getCollectionBySlug } from '@/lib/data/catalog';
import { parseShopParams, listingMetadata } from '@/lib/data/shop-params';
import { Listing, paramsForLinks } from '@/components/store/listing';
import { BannerPicture } from '@/components/store/banner-picture';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function load(slug: string, sp: Record<string, string | string[] | undefined>) {
  const collection = await getCollectionBySlug(slug);
  if (!collection) return null;
  const p = parseShopParams(sp);
  const r = await listProducts({ ...p.filters, collectionId: collection.id });
  return { collection, p, r };
}

export async function generateMetadata({ params, searchParams }: Props) {
  const d = await load((await params).slug, await searchParams);
  if (!d) return { title: 'Collection not found', robots: { index: false } };
  return listingMetadata({
    title: d.collection.seo_title || `${d.collection.name} collection`, description: d.collection.seo_description || d.collection.description,
    path: `/collection/${d.collection.slug}`, page: d.r.page, pages: d.r.pages, filtered: d.p.filtered, image: d.collection.banner_url,
  });
}

export default async function CollectionPage({ params, searchParams }: Props) {
  const d = await load((await params).slug, await searchParams);
  if (!d) notFound();
  const [s, facets] = await Promise.all([getSettings(), getFacets()]);
  const money = { currency: s.store.currency, locale: s.store.currency_locale, display: s.store.currency_display };
  return (
    <>
      {d.collection.banner_url && (
        <div className="relative aspect-[16/9] w-full overflow-hidden bg-stone-100 sm:aspect-[21/8]">
          <BannerPicture src={d.collection.banner_url} alt={d.collection.banner_alt || d.collection.name} priority />
        </div>
      )}
      <Listing
        h1={d.collection.name} intro={d.collection.description} {...d.r} basePath={`/collection/${d.collection.slug}`}
        crumbs={[{ name: 'Home', href: '/' }, { name: 'Collections', href: '/collections' }, { name: d.collection.name }]}
        params={paramsForLinks(d.p.raw)} facets={facets} money={money}
      />
    </>
  );
}
