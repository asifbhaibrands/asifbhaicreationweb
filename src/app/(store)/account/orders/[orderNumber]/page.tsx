import { notFound } from 'next/navigation';
import Link from 'next/link';
import { requirePageUser } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { getSettings } from '@/lib/settings';
import { OrderDetails } from '@/components/store/order-details';
import type { TrackedOrder } from '../../../_actions/checkout';
import { CancelOrderButton } from './cancel-button';

type Props = { params: Promise<{ orderNumber: string }> };

export default async function AccountOrderPage({ params }: Props) {
  const { orderNumber } = await params;
  const ctx = await requirePageUser(`/account/orders/${orderNumber}`);
  const admin = createSupabaseAdmin();
  const { data: o } = await admin.from('orders').select('*, order_items(*)').eq('order_number', orderNumber.toUpperCase()).eq('user_id', ctx.userId).maybeSingle();
  if (!o) notFound();
  const [{ data: events }, s] = await Promise.all([admin.from('order_events').select('event_type,to_value,note,created_at').eq('order_id', o.id).order('created_at'), getSettings()]);
  const data: TrackedOrder = {
    order_number: o.order_number, status: o.status, payment_status: o.payment_status, payment_method: o.payment_method, placed_at: o.placed_at, currency: o.currency,
    subtotal: Number(o.subtotal), discount_total: Number(o.discount_total), shipping_total: Number(o.shipping_total), total: Number(o.total),
    shipping_name: o.shipping_name, shipping_address: o.shipping_address, shipping_city: o.shipping_city, shipping_province: o.shipping_province,
    courier: o.courier, tracking_number: o.tracking_number, tracking_url: o.tracking_url, token: '',
    items: (o.order_items ?? []).map((i: Record<string, unknown>) => ({ product_name: i.product_name as string, size: i.size as string | null, color: i.color as string | null, quantity: i.quantity as number, unit_price: Number(i.unit_price), line_total: Number(i.line_total), image_url: i.image_url as string | null })),
    events: events ?? [],
  };
  const money = { currency: s.store.currency, locale: s.store.currency_locale, display: s.store.currency_display };
  return (
    <div>
      <Link href="/account/orders" className="text-[12px] uppercase tracking-wider2 underline">All orders</Link>
      <h2 className="mb-8 mt-4 font-display text-3xl">Order {o.order_number}</h2>
      <OrderDetails o={data} money={money} />
      {o.status === 'pending' && <div className="mt-10 border-t border-stone-200 pt-6"><CancelOrderButton orderNumber={o.order_number} /></div>}
    </div>
  );
}
