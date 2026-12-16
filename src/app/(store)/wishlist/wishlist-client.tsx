'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useMoney, useStore } from '@/components/store/providers';
import { SmartImage } from '@/components/ui/smart-image';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { WishlistButton } from '@/components/store/wishlist-button';

interface Item { id: string; name: string; slug: string; price: number; compareAt: number | null; image: string | null; alt: string | null; soldOut: boolean; variantId: string | null }

export function WishlistClient() {
  const { wishlist, toggleWish, addItem } = useStore();
  const money = useMoney();
  const [items, setItems] = useState<Item[] | null>(null);
  const key = wishlist.join(',');
  useEffect(() => {
    if (!wishlist.length) { setItems([]); return; }
    let live = true;
    fetch('/api/cart/wishlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: wishlist }) })
      .then((r) => r.json()).then((j) => live && setItems(j.products ?? [])).catch(() => live && setItems([]));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const shown = (items ?? []).filter((i) => wishlist.includes(i.id));
  return (
    <div className="container-page py-8 sm:py-12">
      <h1 className="font-display text-4xl sm:text-5xl">Wishlist</h1>
      {items === null ? (
        <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="aspect-[3/4]" />)}</div>
      ) : shown.length === 0 ? (
        <EmptyState title="Your wishlist is empty" body="Tap the heart on any piece to save it here." action={<Link href="/shop" className="btn-primary">Discover the collection</Link>} />
      ) : (
        <ul className="mt-8 grid grid-cols-2 gap-x-3 gap-y-10 lg:grid-cols-4 lg:gap-x-5">
          {shown.map((p) => (
            <li key={p.id} className="relative">
              <Link href={`/product/${p.slug}`} className="block">
                <div className="relative aspect-[3/4] bg-stone-100"><SmartImage src={p.image} alt={p.alt || p.name} fill sizes="(min-width:1024px) 25vw, 50vw" className="object-cover" /></div>
                <div className="mt-3 flex justify-between gap-2 text-[12px] uppercase tracking-wider2"><h2 className="font-sans font-normal">{p.name}</h2><span>{money(p.price)}</span></div>
              </Link>
              <WishlistButton productId={p.id} name={p.name} className="absolute right-2 top-2 rounded-full bg-paper/80 p-1.5" />
              {p.soldOut ? <p className="mt-2 text-xs text-danger">Sold out</p>
                : p.variantId ? <button className="btn-outline btn-sm mt-3 w-full" onClick={() => { addItem(p.variantId!); toggleWish(p.id); }}>Move to bag</button>
                : <Link href={`/product/${p.slug}`} className="btn-outline btn-sm mt-3 w-full">Choose options</Link>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
