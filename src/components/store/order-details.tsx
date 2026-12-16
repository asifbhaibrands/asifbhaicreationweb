import Link from 'next/link';
import { SmartImage } from '@/components/ui/smart-image';
import { Badge, orderStatusTone, paymentStatusTone } from '@/components/ui/feedback';
import { formatDateTime, formatPrice } from '@/lib/format';
import type { TrackedOrder } from '@/app/(store)/_actions/checkout';
import type { Money } from './providers';

const STEPS = ['pending', 'confirmed', 'processing', 'shipped', 'delivered'] as const;
const EVENT_LABEL: Record<string, string> = { placed: 'Order placed', status_changed: 'Status updated', payment_status_changed: 'Payment updated', cancelled: 'Order cancelled', refunded: 'Payment refunded', tracking_updated: 'Tracking updated' };

export function OrderDetails({ o, money }: { o: TrackedOrder; money: Money }) {
  const fmt = (n: number) => formatPrice(n, { currency: o.currency || money.currency, currency_locale: money.locale, currency_display: money.display });
  const idx = STEPS.indexOf(o.status as (typeof STEPS)[number]);
  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone={orderStatusTone(o.status)}>{o.status}</Badge>
        <Badge tone={paymentStatusTone(o.payment_status)}>Payment: {o.payment_status}</Badge>
        <span className="text-sm text-stone-500">Placed {formatDateTime(o.placed_at)} · {o.payment_method === 'cod' ? 'Cash on delivery' : 'Online payment'}</span>
      </div>

      {o.status !== 'cancelled' ? (
        <ol className="grid grid-cols-5 gap-1 text-center text-[10px] uppercase tracking-wider2 sm:text-[11px]" aria-label="Order progress">
          {STEPS.map((s, i) => (
            <li key={s} aria-current={i === idx ? 'step' : undefined} className={i <= idx ? 'text-ink' : 'text-stone-400'}>
              <div className={`mb-2 h-[3px] ${i <= idx ? 'bg-ink' : 'bg-stone-200'}`} />{s}
            </li>
          ))}
        </ol>
      ) : <p className="text-sm text-danger">This order was cancelled.</p>}

      {(o.tracking_number || o.courier) && (
        <div className="border border-stone-200 p-5 text-sm">
          <p className="eyebrow mb-2 !text-ink">Shipment tracking</p>
          {o.courier && <p>Courier: {o.courier}</p>}
          {o.tracking_number && <p>Tracking number: <span className="font-medium">{o.tracking_number}</span></p>}
          {o.tracking_url && /^https?:\/\//.test(o.tracking_url) && <a className="mt-2 inline-block underline" href={o.tracking_url} target="_blank" rel="noopener noreferrer">Track your parcel</a>}
        </div>
      )}

      <div className="grid gap-10 lg:grid-cols-[1.5fr_1fr]">
        <ul className="divide-y divide-stone-200 border-y border-stone-200">
          {o.items.map((i, k) => (
            <li key={k} className="flex gap-4 py-4 text-sm">
              <div className="relative h-24 w-[72px] shrink-0 bg-stone-100"><SmartImage src={i.image_url} alt={i.product_name} fill sizes="72px" className="object-cover" /></div>
              <div className="flex-1">
                <p className="text-[13px] uppercase tracking-wider2">{i.product_name}</p>
                <p className="mt-1 text-xs text-stone-500">{[i.size && `Size ${i.size}`, i.color].filter(Boolean).join(' · ')}</p>
                <p className="mt-1 text-xs text-stone-500">Qty {i.quantity} × {fmt(i.unit_price)}</p>
              </div>
              <p>{fmt(i.line_total)}</p>
            </li>
          ))}
        </ul>
        <div className="space-y-8 text-sm">
          <dl className="space-y-2">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{fmt(o.subtotal)}</dd></div>
            {o.discount_total > 0 && <div className="flex justify-between text-success"><dt>Discount</dt><dd>−{fmt(o.discount_total)}</dd></div>}
            <div className="flex justify-between"><dt>Shipping</dt><dd>{o.shipping_total === 0 ? 'Free' : fmt(o.shipping_total)}</dd></div>
            <div className="flex justify-between border-t border-stone-200 pt-3 text-base font-medium"><dt>Total</dt><dd>{fmt(o.total)}</dd></div>
          </dl>
          <div><p className="eyebrow mb-2 !text-ink">Delivery address</p><address className="not-italic text-stone-600">{o.shipping_name}<br />{o.shipping_address}<br />{o.shipping_city}, {o.shipping_province}</address></div>
        </div>
      </div>

      {o.events.length > 0 && (
        <div>
          <h2 className="eyebrow mb-4 !text-ink">Order history</h2>
          <ul className="space-y-3 border-l border-stone-200 pl-5 text-sm">
            {o.events.map((e, i) => (
              <li key={i} className="relative"><span className="absolute -left-[25px] top-1.5 h-2 w-2 rounded-full bg-ink" aria-hidden />
                <p>{EVENT_LABEL[e.event_type] ?? e.event_type}{e.to_value ? ` → ${e.to_value}` : ''}</p>
                <p className="text-xs text-stone-500">{formatDateTime(e.created_at)}{e.note ? ` · ${e.note}` : ''}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-stone-500">Questions about your order? <Link href="/contact" className="underline">Contact us</Link> and quote {o.order_number}.</p>
    </div>
  );
}
