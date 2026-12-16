import { getSettings } from '@/lib/settings';
import { listProducts, getFacets } from '@/lib/data/catalog';
import { parseShopParams, listingMetadata } from '@/lib/data/shop-params';
import { Listing, paramsForLinks } from '@/components/store/listing';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props) {
  const p = parseShopParams(await searchParams);
  return listingMetadata({ title: p.raw.q ? `Search: ${p.raw.q}` : 'Search', path: '/search', page: 1, pages: 1, filtered: true, noindex: true });
}

export default async function SearchPage({ searchParams }: Props) {
  const p = parseShopParams(await searchParams);
  const q = p.raw.q?.trim() ?? '';
  const [s, r, facets] = await Promise.all([getSettings(), q ? listProducts(p.filters) : Promise.resolve({ products: [], total: 0, page: 1, pages: 1 }), getFacets()]);
  const money = { currency: s.store.currency, locale: s.store.currency_locale, display: s.store.currency_display };
  return (
    <Listing
      h1={q ? `Results for “${q}”` : 'Search'} intro={q ? undefined : 'Use the search icon in the header to find a product.'}
      crumbs={[{ name: 'Home', href: '/' }, { name: 'Search' }]} {...r} basePath="/search" params={paramsForLinks(p.raw)} facets={facets} money={money}
      empty={q ? `We couldn't find anything for “${q}”. Check the spelling or try a broader term.` : undefined}
    />
  );
}
