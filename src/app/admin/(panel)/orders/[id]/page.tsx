import Link from 'next/link';
import { requirePageStaff, hasPermission } from '@/lib/auth/guards';
import { loadOrder } from '@/lib/admin/order-data';
import { getSettings } from '@/lib/settings';
import { PageHeader } from '@/components/admin/page-header';
import { Badge, orderStatusTone, paymentStatusTone } from '@/components/ui/feedback';
import { SmartImage } from '@/components/ui/smart-image';
import { OrderActions, NoteForm } from '@/components/admin/orders/order-actions';
import { formatDateTime, formatPrice } from '@/lib/format';

export const metadata = { title: 'Order' };

const EVENT_LABEL: Record<string, string> = {
  placed: 'Order placed', status_changed: 'Status changed', payment_status_changed: 'Payment status changed',
  cancelled: 'Order cancelled', refunded: 'Refund recorded', tracking_updated: 'Tracking updated',
};

export default async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePageStaff(['view_orders', 'manage_orders']);
  const { id } = await params;
  const [{ order: o, items, events, notes, payments, actors }, settings] = await Promise.all([loadOrder(id), getSettings()]);
  const canManage = hasPermission(ctx, 'manage_orders');
  const money = (n: number) => formatPrice(n, { ...settings.store, currency: o.currency });

  return (
    <>
      <PageHeader
        title={`Order ${o.order_number}`}
        description={`Placed ${formatDateTime(o.placed_at)}`}
        actions={<>
          <Link href="/admin/orders" className="btn-ghost btn-sm">← All orders</Link>
          <Link href={`/admin/orders/${o.id}/print`} className="btn-outline btn-sm">Invoice / packing slip</Link>
        </>}
      />
      <div className="mb-6 flex flex-wrap gap-2">
        <Badge tone={orderStatusTone(o.status)}>{o.status}</Badge>
        <Badge tone={paymentStatusTone(o.payment_status)}>payment {o.payment_status}</Badge>
        <Badge>{o.payment_method === 'cod' ? 'Cash on delivery' : 'Online payment'}</Badge>
        {o.coupon_code && <Badge tone="info">Coupon {o.coupon_code}</Badge>}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="admin-card">
            <h2 className="border-b border-stone-200 px-4 py-3 font-sans text-sm font-medium uppercase tracking-wider2">Items</h2>
            <ul className="divide-y divide-stone-100">
              {items.map((i) => (
                <li key={i.id} className="flex gap-3 px-4 py-3">
                  <div className="relative h-20 w-16 shrink-0 overflow-hidden bg-stone-100"><SmartImage src={i.image_url} alt={i.product_name} fill sizes="64px" className="object-cover" /></div>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-medium">{i.product_name}</p>
                    <p className="text-xs text-stone-500">{[i.size && `Size ${i.size}`, i.color].filter(Boolean).join(' · ')} {i.sku && `· SKU ${i.sku}`}</p>
                    <p className="mt-1 text-xs text-stone-500">{money(Number(i.unit_price))} × {i.quantity}</p>
                  </div>
                  <p className="whitespace-nowrap text-sm font-medium">{money(Number(i.line_total))}</p>
                </li>
              ))}
            </ul>
            <dl className="space-y-1.5 border-t border-stone-200 px-4 py-4 text-sm">
              <div className="flex justify-between"><dt className="text-stone-500">Subtotal</dt><dd>{money(Number(o.subtotal))}</dd></div>
              {Number(o.discount_total) > 0 && <div className="flex justify-between"><dt className="text-stone-500">Discount {o.coupon_code && `(${o.coupon_code})`}</dt><dd>−{money(Number(o.discount_total))}</dd></div>}
              <div className="flex justify-between"><dt className="text-stone-500">Shipping</dt><dd>{money(Number(o.shipping_total))}</dd></div>
              <div className="flex justify-between border-t border-stone-200 pt-2 text-base font-medium"><dt>Total</dt><dd>{money(Number(o.total))}</dd></div>
            </dl>
          </section>

          <div className="grid gap-6 sm:grid-cols-2">
            <section className="admin-card p-4 text-sm">
              <h2 className="mb-3 font-sans text-sm font-medium uppercase tracking-wider2">Customer</h2>
              <p className="font-medium">{o.shipping_name}</p>
              <p className="break-all text-stone-600">{o.email}</p>
              <p className="text-stone-600">{o.phone}</p>
              {o.customer_id && <Link href={`/admin/customers/${o.customer_id}`} className="mt-2 inline-block text-xs underline">View customer profile</Link>}
              {o.customer_note && <p className="mt-3 border-l-2 border-stone-300 pl-3 text-stone-600"><span className="text-xs uppercase tracking-wider2 text-stone-400">Customer note</span><br />{o.customer_note}</p>}
            </section>
            <section className="admin-card p-4 text-sm">
              <h2 className="mb-3 font-sans text-sm font-medium uppercase tracking-wider2">Ship to</h2>
              <address className="not-italic text-stone-600">{o.shipping_name}<br />{o.shipping_address}<br />{o.shipping_city}, {o.shipping_province} {o.shipping_postal}<br />{o.shipping_country}</address>
              {(o.courier || o.tracking_number) && (
                <p className="mt-3 text-xs text-stone-500">{o.courier} {o.tracking_number} {o.tracking_url && <a className="underline" href={o.tracking_url} target="_blank" rel="noopener noreferrer">Track parcel</a>}</p>
              )}
              {o.cancelled_reason && <p className="mt-3 text-xs text-danger">Cancelled: {o.cancelled_reason}</p>}
            </section>
          </div>

          <section className="admin-card p-4">
            <h2 className="mb-3 font-sans text-sm font-medium uppercase tracking-wider2">Payments</h2>
            {payments.length === 0 ? <p className="text-sm text-stone-500">No payment records.</p> : (
              <div className="overflow-x-auto"><table className="w-full min-w-[420px] text-sm"><tbody>
                {payments.map((p) => (
                  <tr key={p.id} className="border-b border-stone-100 last:border-0">
                    <td className="py-2 pr-3 capitalize">{p.provider}</td><td className="py-2 pr-3 text-xs text-stone-500">{p.provider_ref ?? '—'}</td>
                    <td className="py-2 pr-3">{money(Number(p.amount))}</td><td className="py-2"><Badge tone={paymentStatusTone(p.status)}>{p.status}</Badge></td>
                  </tr>
                ))}
              </tbody></table></div>
            )}
          </section>

          <section className="admin-card p-4">
            <h2 className="mb-4 font-sans text-sm font-medium uppercase tracking-wider2">History</h2>
            <ol className="space-y-4 border-l border-stone-200 pl-4">
              {events.map((e) => (
                <li key={e.id} className="relative text-sm">
                  <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-ink" />
                  <p className="font-medium">{EVENT_LABEL[e.event_type] ?? e.event_type}{e.to_value && e.event_type !== 'tracking_updated' && <span className="font-normal text-stone-600"> {e.from_value ? `${e.from_value} → ` : '→ '}{e.to_value}</span>}</p>
                  {e.note && <p className="text-stone-600">{e.note}</p>}
                  <p className="text-xs text-stone-400">{formatDateTime(e.created_at)} · {e.actor_id ? actors[e.actor_id] ?? 'Staff' : 'System / customer'}</p>
                </li>
              ))}
            </ol>
          </section>

          <section className="admin-card p-4">
            <h2 className="mb-3 font-sans text-sm font-medium uppercase tracking-wider2">Internal notes</h2>
            {notes.length === 0 && <p className="text-sm text-stone-500">No notes yet.</p>}
            <ul className="space-y-3">
              {notes.map((n) => (
                <li key={n.id} className="rounded bg-stone-50 p-3 text-sm"><p className="whitespace-pre-wrap">{n.body}</p><p className="mt-1 text-xs text-stone-400">{n.author_id ? actors[n.author_id] ?? 'Staff' : 'Staff'} · {formatDateTime(n.created_at)}</p></li>
              ))}
            </ul>
            <NoteForm orderId={o.id} canManage={canManage} />
          </section>
        </div>

        <div><OrderActions order={o} canManage={canManage} /></div>
      </div>
    </>
  );
}
