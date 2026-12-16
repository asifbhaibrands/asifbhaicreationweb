import Link from 'next/link';
import { requirePageStaff } from '@/lib/auth/guards';
import { loadOrder } from '@/lib/admin/order-data';
import { getSettings } from '@/lib/settings';
import { PrintButton } from '@/components/admin/orders/print-button';
import { formatDateTime, formatPrice } from '@/lib/format';

export const metadata = { title: 'Invoice' };

export default async function PrintOrder({ params }: { params: Promise<{ id: string }> }) {
  await requirePageStaff(['view_orders', 'manage_orders']);
  const { id } = await params;
  const [{ order: o, items }, s] = await Promise.all([loadOrder(id), getSettings()]);
  const money = (n: number) => formatPrice(n, { ...s.store, currency: o.currency });
  const a = s.address;
  return (
    <div className="mx-auto max-w-3xl bg-paper p-6 sm:p-10">
      {/* hide the admin chrome when printing */}
      <style>{`@media print{aside,header{display:none!important}.lg\\:pl-64{padding-left:0!important}main{padding:0!important;max-width:none!important}body{background:#fff!important}}`}</style>
      <div className="mb-6 flex items-center justify-between print:hidden">
        <Link href={`/admin/orders/${o.id}`} className="btn-ghost btn-sm">← Back to order</Link>
        <PrintButton />
      </div>
      <header className="flex flex-col justify-between gap-4 border-b border-ink pb-6 sm:flex-row">
        <div>
          <h1 className="font-display text-3xl">{s.general.business_name}</h1>
          <p className="mt-1 text-sm text-stone-600">
            {[a.address_line, a.city, a.province, a.postal_code, a.country].filter(Boolean).join(', ')}<br />
            {[s.general.phone, s.general.email].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="text-sm sm:text-right"><p className="font-medium uppercase tracking-wider2">Invoice / packing slip</p><p>{o.order_number}</p><p className="text-stone-600">{formatDateTime(o.placed_at)}</p></div>
      </header>
      <section className="grid gap-6 py-6 text-sm sm:grid-cols-2">
        <div><p className="mb-1 text-[11px] uppercase tracking-wider2 text-stone-500">Ship to</p><address className="not-italic">{o.shipping_name}<br />{o.shipping_address}<br />{o.shipping_city}, {o.shipping_province} {o.shipping_postal}<br />{o.shipping_country}<br />{o.phone}</address></div>
        <div><p className="mb-1 text-[11px] uppercase tracking-wider2 text-stone-500">Payment</p><p>{o.payment_method === 'cod' ? 'Cash on delivery' : 'Online'} · {o.payment_status}</p>{o.payment_method === 'cod' && o.payment_status !== 'paid' && <p className="mt-1 font-medium">Amount to collect: {money(Number(o.total))}</p>}</div>
      </section>
      <table className="w-full text-sm">
        <thead><tr className="border-y border-stone-300 text-left text-[11px] uppercase tracking-wider2 text-stone-500"><th className="py-2">Item</th><th className="py-2">Qty</th><th className="py-2 text-right">Price</th><th className="py-2 text-right">Total</th></tr></thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id} className="border-b border-stone-100 align-top"><td className="py-2 pr-2"><p className="font-medium">{i.product_name}</p><p className="text-xs text-stone-500">{[i.size && `Size ${i.size}`, i.color, i.sku].filter(Boolean).join(' · ')}</p></td><td className="py-2">{i.quantity}</td><td className="py-2 text-right">{money(Number(i.unit_price))}</td><td className="py-2 text-right">{money(Number(i.line_total))}</td></tr>
          ))}
        </tbody>
      </table>
      <dl className="ml-auto mt-4 w-full max-w-xs space-y-1 text-sm">
        <div className="flex justify-between"><dt>Subtotal</dt><dd>{money(Number(o.subtotal))}</dd></div>
        {Number(o.discount_total) > 0 && <div className="flex justify-between"><dt>Discount</dt><dd>−{money(Number(o.discount_total))}</dd></div>}
        <div className="flex justify-between"><dt>Shipping</dt><dd>{money(Number(o.shipping_total))}</dd></div>
        <div className="flex justify-between border-t border-ink pt-2 text-base font-medium"><dt>Total</dt><dd>{money(Number(o.total))}</dd></div>
      </dl>
      {o.customer_note && <p className="mt-6 text-sm"><span className="text-[11px] uppercase tracking-wider2 text-stone-500">Customer note: </span>{o.customer_note}</p>}
    </div>
  );
}
