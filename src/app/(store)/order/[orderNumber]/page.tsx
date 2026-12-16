import { notFound } from 'next/navigation';
import Link from 'next/link';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { getAuth } from '@/lib/auth/guards';
import { getSettings } from '@/lib/settings';
import { verifyOrderToken } from '@/lib/data/order-token';
import { buildMetadata } from '@/lib/seo';
import { OrderDetails } from '@/components/store/order-details';
import { ClearCartOnMount } from '@/components/store/clear-cart';
import type { TrackedOrder } from '../../_actions/checkout';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ orderNumber: string }>; searchParams: Promise<{ t?: string; paid?: string }> };
export const generateMetadata = async ({ params }: Props) => buildMetadata({ title: `Order ${(await params).orderNumber}`, path: `/order/${(await params).orderNumber}`, noindex: true });

export default async function OrderPage({ params, searchParams }: Props) {
  const { orderNumber } = await params;
  const { t, paid } = await searchParams;
  const admin = createSupabaseAdmin();
  const { data: o } = await admin.from('orders').select('*, order_items(*)').eq('order_number', orderNumber.toUpperCase()).maybeSingle();
  if (!o) notFound();
  const ctx = await getAuth();
  const allowed = verifyOrderToken(o.order_number, o.email, t) || (!!ctx && !ctx.isAnonymous && o.user_id === ctx.userId);
  if (!allowed) notFound(); // same response as "does not exist": no order enumeration
  const [{ data: events }, s] = await Promise.all([admin.from('order_events').select('event_type,to_value,note,created_at').eq('order_id', o.id).order('created_at'), getSettings()]);
  const money = { currency: s.store.currency, locale: s.store.currency_locale, display: s.store.currency_display };
  const data: TrackedOrder = {
    order_number: o.order_number, status: o.status, payment_status: o.payment_status, payment_method: o.payment_method, placed_at: o.placed_at, currency: o.currency,
    subtotal: Number(o.subtotal), discount_total: Number(o.discount_total), shipping_total: Number(o.shipping_total), total: Number(o.total),
    shipping_name: o.shipping_name, shipping_address: o.shipping_address, shipping_city: o.shipping_city, shipping_province: o.shipping_province,
    courier: o.courier, tracking_number: o.tracking_number, tracking_url: o.tracking_url, token: '',
    items: (o.order_items ?? []).map((i: Record<string, unknown>) => ({ product_name: i.product_name as string, size: i.size as string | null, color: i.color as string | null, quantity: i.quantity as number, unit_price: Number(i.unit_price), line_total: Number(i.line_total), image_url: i.image_url as string | null })),
    events: events ?? [],
  };
  const awaiting = o.payment_method === 'online' && o.payment_status === 'pending' && o.status !== 'cancelled';
  return (
    <div className="container-page max-w-4xl py-10 sm:py-14">
      <ClearCartOnMount />
      <p className="eyebrow">Order {o.order_number}</p>
      <h1 className="mt-2 font-display text-4xl sm:text-5xl">{o.status === 'cancelled' ? 'Order cancelled' : awaiting ? 'Awaiting payment confirmation' : 'Thank you for your order'}</h1>
      {o.status !== 'cancelled' && !awaiting && (
        <p className="mt-3 max-w-xl text-sm text-stone-600">
          We have received your order{o.payment_method === 'cod' ? ' and will contact you on ' + o.phone + ' to confirm delivery. Please keep the exact amount ready for cash on delivery.' : '.'} Save this page link or your order number ({o.order_number}) to track it any time.
        </p>
      )}
      {awaiting && <p className="mt-3 max-w-xl text-sm text-stone-600">{paid === 'pending' ? 'We are waiting for the payment gateway to confirm your payment. This page will show Paid once it is verified.' : 'Your payment has not been confirmed yet.'} Your items are reserved while we wait.</p>}
      <div className="mt-10"><OrderDetails o={data} money={money} /></div>
      <Link href="/shop" className="btn-outline mt-12">Continue shopping</Link>
    </div>
  );
}
