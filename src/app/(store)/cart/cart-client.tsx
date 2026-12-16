'use client';
import Link from 'next/link';
import { useStore } from '@/components/store/providers';
import { CartLines } from '@/components/store/cart-drawer';
import { CouponBox, Totals } from '@/components/store/coupon-box';
import { EmptyState } from '@/components/ui/feedback';

export function CartPageClient() {
  const { items, quote } = useStore();
  const blocked = !!quote && (quote.lines.some((l) => !l.available) || quote.lines.length === 0);
  return (
    <div className="container-page py-8 sm:py-12">
      <h1 className="font-display text-4xl sm:text-5xl">Shopping bag</h1>
      {items.length === 0 ? (
        <EmptyState title="Your bag is empty" body="Discover something you love." action={<Link href="/shop" className="btn-primary">Continue shopping</Link>} />
      ) : (
        <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_380px] lg:gap-16">
          <CartLines />
          <aside className="h-fit space-y-6 bg-stone-50 p-6 lg:sticky lg:top-28" aria-label="Order summary">
            <CouponBox />
            <Totals />
            {blocked && <p className="text-xs text-danger">Remove unavailable items to continue.</p>}
            <Link href="/checkout" aria-disabled={blocked} className={`btn-primary w-full ${blocked ? 'pointer-events-none opacity-40' : ''}`}>Proceed to checkout</Link>
            <Link href="/shop" className="block text-center text-xs uppercase tracking-wider2 underline">Continue shopping</Link>
          </aside>
        </div>
      )}
    </div>
  );
}
