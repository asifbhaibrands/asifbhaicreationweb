import Link from 'next/link';
import { requirePageUser } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { getSettings } from '@/lib/settings';
import { formatDate, formatPrice } from '@/lib/format';
import { Badge, EmptyState, orderStatusTone } from '@/components/ui/feedback';

export default async function OrdersPage() {
  const ctx = await requirePageUser('/account/orders');
  const [s, { data }] = await Promise.all([
    getSettings(),
    createSupabaseAdmin().from('orders').select('order_number,status,payment_status,total,currency,placed_at').eq('user_id', ctx.userId).order('placed_at', { ascending: false }).limit(100),
  ]);
  const fmt = { currency: s.store.currency, currency_locale: s.store.currency_locale, currency_display: s.store.currency_display };
  return (
    <section aria-labelledby="ord-h">
      <h2 id="ord-h" className="mb-6 font-display text-2xl">Orders</h2>
      {!data?.length ? (
        <EmptyState title="No orders yet" body="When you place an order it will appear here." action={<Link href="/shop" className="btn-primary">Start shopping</Link>} />
      ) : (
        <ul className="divide-y divide-stone-200 border-y border-stone-200">
          {data.map((o) => (
            <li key={o.order_number}>
              <Link href={`/account/orders/${o.order_number}`} className="flex flex-wrap items-center justify-between gap-3 py-5 hover:bg-stone-50">
                <div><p className="font-medium">{o.order_number}</p><p className="text-xs text-stone-500">{formatDate(o.placed_at)}</p></div>
                <Badge tone={orderStatusTone(o.status)}>{o.status}</Badge>
                <p className="text-sm">{formatPrice(Number(o.total), { ...fmt, currency: o.currency || fmt.currency })}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
