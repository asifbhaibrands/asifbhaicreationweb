import { getSettings } from '@/lib/settings';
import { listProducts, getFacets } from '@/lib/data/catalog';
import { parseShopParams, listingMetadata } from '@/lib/data/shop-params';
import { Listing, paramsForLinks } from '@/components/store/listing';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const PATH = '/shop';
const FLAG = undefined as undefined | 'new' | 'best';

export async function generateMetadata({ searchParams }: Props) {
  const p = parseShopParams(await searchParams);
  const r = await listProducts({ ...p.filters, flag: FLAG });
  return listingMetadata({ title: 'Shop all', description: 'Browse the full collection of women’s fashion.', path: PATH, page: r.page, pages: r.pages, filtered: p.filtered });
}

export default async function Page({ searchParams }: Props) {
  const p = parseShopParams(await searchParams);
  const [s, r, facets] = await Promise.all([getSettings(), listProducts({ ...p.filters, flag: FLAG }), getFacets()]);
  const money = { currency: s.store.currency, locale: s.store.currency_locale, display: s.store.currency_display };
  return (
    <Listing h1="Shop all" intro="Browse the full collection of women’s fashion." crumbs={[{ name: 'Home', href: '/' }, { name: 'Shop all' }]} {...r} basePath={PATH} params={paramsForLinks(p.raw)} facets={facets} money={money} />
  );
}
