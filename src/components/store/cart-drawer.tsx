'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMoney, useStore } from './providers';
import { SmartImage } from '@/components/ui/smart-image';
import { Spinner } from '@/components/ui/feedback';

export function CartLines({ compact = false }: { compact?: boolean }) {
  const { items, quote, setQty, removeItem, quoting } = useStore();
  const money = useMoney();
  if (!items.length) return null;
  if (!quote) return <div className="flex justify-center py-10"><Spinner /></div>;
  return (
    <ul className="divide-y divide-stone-200" aria-busy={quoting}>
      {quote.lines.map((l) => (
        <li key={l.variantId} className="flex gap-4 py-5">
          <Link href={`/product/${l.slug}`} className={`relative shrink-0 bg-stone-100 ${compact ? 'h-24 w-[72px]' : 'h-32 w-24 sm:h-40 sm:w-[120px]'}`}>
            <SmartImage src={l.image} alt={l.name} fill sizes="120px" className="object-cover" />
          </Link>
          <div className="flex min-w-0 flex-1 flex-col text-sm">
            <div className="flex justify-between gap-3">
              <Link href={`/product/${l.slug}`} className="min-w-0 truncate text-[13px] uppercase tracking-wider2 hover:opacity-60">{l.name}</Link>
              <span className="shrink-0">{money(l.unitPrice)}</span>
            </div>
            <p className="mt-1 text-xs text-stone-500">{[l.size && `Size ${l.size}`, l.color].filter(Boolean).join(' · ')}</p>
            {l.compareAt && <p className="text-xs text-stone-400 line-through">{money(l.compareAt)}</p>}
            {!l.available ? (
              <p className="mt-2 text-xs text-danger">No longer available</p>
            ) : l.requestedQuantity > l.quantity ? (
              <p className="mt-2 text-xs text-amber-700">Only {l.stock} left - quantity adjusted</p>
            ) : l.stock <= 3 ? (
              <p className="mt-2 text-xs text-amber-700">Only {l.stock} left</p>
            ) : null}
            <div className="mt-auto flex items-center justify-between pt-3">
              <div className="inline-flex items-center border border-stone-300">
                <button className="h-8 w-8 hover:bg-stone-100" aria-label={`Decrease quantity of ${l.name}`} onClick={() => setQty(l.variantId, l.quantity - 1)}>−</button>
                <span className="w-8 text-center text-xs" aria-live="polite">{l.quantity}</span>
                <button className="h-8 w-8 hover:bg-stone-100 disabled:opacity-30" disabled={!l.available || l.quantity >= Math.min(20, l.stock)} aria-label={`Increase quantity of ${l.name}`} onClick={() => setQty(l.variantId, l.quantity + 1)}>+</button>
              </div>
              <button className="text-xs uppercase tracking-wider2 text-stone-500 underline hover:text-ink" onClick={() => removeItem(l.variantId)}>Remove</button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function CartDrawer() {
  const { drawerOpen, setDrawerOpen, items, quote } = useStore();
  const money = useMoney();
  const path = usePathname();
  useEffect(() => setDrawerOpen(false), [path, setDrawerOpen]);
  useEffect(() => {
    if (!drawerOpen) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setDrawerOpen(false);
    document.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [drawerOpen, setDrawerOpen]);
  if (!drawerOpen) return null;
  return (
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label="Shopping bag">
      <div className="absolute inset-0 bg-ink/40" onClick={() => setDrawerOpen(false)} />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-md animate-slide-in flex-col bg-paper">
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
          <h2 className="font-sans text-[12px] uppercase tracking-wider2">Shopping bag ({items.reduce((s, i) => s + i.quantity, 0)})</h2>
          <button onClick={() => setDrawerOpen(false)} aria-label="Close bag" className="p-1 text-2xl leading-none">×</button>
        </div>
        <div className="flex-1 overflow-y-auto px-5">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-5 text-center">
              <p className="font-display text-2xl">Your bag is empty</p>
              <Link href="/shop" className="btn-outline" onClick={() => setDrawerOpen(false)}>Continue shopping</Link>
            </div>
          ) : <CartLines compact />}
        </div>
        {items.length > 0 && (
          <div className="safe-bottom border-t border-stone-200 px-5 py-4">
            <div className="flex justify-between text-sm"><span>Subtotal</span><span>{quote ? money(quote.subtotal) : '…'}</span></div>
            <p className="mt-1 text-xs text-stone-500">Shipping and coupons are applied at checkout.</p>
            <div className="mt-4 grid gap-2">
              <Link href="/checkout" className="btn-primary" onClick={() => setDrawerOpen(false)}>Checkout</Link>
              <Link href="/cart" className="btn-outline" onClick={() => setDrawerOpen(false)}>View bag</Link>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
