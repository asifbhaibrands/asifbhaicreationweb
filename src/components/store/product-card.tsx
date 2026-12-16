import Link from 'next/link';
import { SmartImage } from '@/components/ui/smart-image';
import { WishlistButton } from './wishlist-button';
import { formatPrice } from '@/lib/format';
import type { ProductCardData } from '@/lib/data/catalog';
import type { Money } from './providers';

export function ProductCard({ p, money, priority = false, sizes = '(min-width:1024px) 25vw, 50vw' }: { p: ProductCardData; money: Money; priority?: boolean; sizes?: string }) {
  const fmt = (n: number) => formatPrice(n, { currency: money.currency, currency_locale: money.locale, currency_display: money.display });
  const [first, second] = p.images;
  const onSale = p.sale_price != null;
  return (
    <article className="group relative">
      <Link href={`/product/${p.slug}`} className="block" aria-label={p.name}>
        <div className="relative aspect-[3/4] overflow-hidden bg-stone-100">
          <SmartImage src={first?.url} alt={first?.alt || p.name} fill sizes={sizes} priority={priority}
            className={`object-cover transition duration-700 ${second ? 'group-hover:opacity-0' : 'group-hover:scale-[1.03]'}`} />
          {second && <SmartImage src={second.url} alt={second.alt || `${p.name} - alternate view`} fill sizes={sizes} className="object-cover opacity-0 transition duration-700 group-hover:opacity-100" />}
          <div className="absolute left-2 top-2 flex flex-col gap-1">
            {p.is_new_arrival && <span className="bg-paper px-2 py-1 text-[10px] uppercase tracking-wider2">New</span>}
            {onSale && <span className="bg-ink px-2 py-1 text-[10px] uppercase tracking-wider2 text-paper">Sale</span>}
            {p.soldOut && <span className="bg-stone-200 px-2 py-1 text-[10px] uppercase tracking-wider2 text-stone-600">Sold out</span>}
          </div>
        </div>
        <div className="mt-3 flex items-start justify-between gap-3 text-[12px] uppercase tracking-wider2">
          <h3 className="min-w-0 font-sans font-normal leading-snug">{p.name}</h3>
          <p className="shrink-0 text-right">
            {onSale ? <><span className="mr-1.5 text-stone-400 line-through">{fmt(p.base_price)}</span><span>{fmt(p.sale_price!)}</span></> : fmt(p.base_price)}
          </p>
        </div>
        {p.colors.length > 1 && <p className="mt-1 text-[11px] text-stone-500">{p.colors.length} colours</p>}
      </Link>
      <WishlistButton productId={p.id} name={p.name} className="absolute right-2 top-2 rounded-full bg-paper/80 p-1.5 backdrop-blur" />
    </article>
  );
}

export function ProductGrid({ products, money, priorityFirst = 0 }: { products: ProductCardData[]; money: Money; priorityFirst?: number }) {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-10 lg:grid-cols-4 lg:gap-x-5">
      {products.map((p, i) => <li key={p.id}><ProductCard p={p} money={money} priority={i < priorityFirst} /></li>)}
    </ul>
  );
}
