import { getSettings } from '@/lib/settings';
import { listProducts, getFacets } from '@/lib/data/catalog';
import { parseShopParams, listingMetadata } from '@/lib/data/shop-params';
import { Listing, paramsForLinks } from '@/components/store/listing';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const PATH = '/best-sellers';
const FLAG = 'best';

export async function generateMetadata({ searchParams }: Props) {
  const p = parseShopParams(await searchParams);
  const r = await listProducts({ ...p.filters, flag: FLAG });
  return listingMetadata({ title: 'Best sellers', description: 'Our most loved pieces.', path: PATH, page: r.page, pages: r.pages, filtered: p.filtered });
}

export default async function Page({ searchParams }: Props) {
  const p = parseShopParams(await searchParams);
  const [s, r, facets] = await Promise.all([getSettings(), listProducts({ ...p.filters, flag: FLAG }), getFacets()]);
  const money = { currency: s.store.currency, locale: s.store.currency_locale, display: s.store.currency_display };
  return (
    <Listing h1="Best sellers" intro="Our most loved pieces." crumbs={[{ name: 'Home', href: '/' }, { name: 'Best sellers' }]} {...r} basePath={PATH} params={paramsForLinks(p.raw)} facets={facets} money={money} />
  );
}
