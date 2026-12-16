'use server';
import { getAuth, requireUser } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { createSupabaseServer } from '@/lib/supabase/server';
import { getSettings } from '@/lib/settings';
import { getActiveProvider, onlinePaymentsAvailable } from '@/lib/payments';
import { checkoutSchema, trackSchema } from '@/lib/validation/checkout';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { mapDbError, runAction, UserError, variantFromDbError, type ActionResult } from '@/lib/actions';
import { makeOrderToken } from '@/lib/data/order-token';

export interface PlaceOrderResult { redirectUrl: string; orderNumber: string; outOfStockVariantId?: string }

/**
 * Places an order. Prices, discounts, shipping and stock are decided INSIDE the database (place_order()).
 * The browser only supplies variant ids + quantities; user_id comes from the verified session.
 * NOTE: no confirmation email is sent - no email provider is configured in this project.
 */
export async function placeOrderAction(input: unknown): Promise<ActionResult<PlaceOrderResult> & { outOfStockVariantId?: string }> {
  let stockVariant: string | undefined;
  const result = await runAction(async () => {
    const data = checkoutSchema.parse(input);
    const ip = await clientIp();
    if (!(await rateLimit(`checkout:${ip}`, 10, 600)) || !(await rateLimit(`checkout-e:${data.email}`, 6, 600))) {
      throw new UserError('Too many order attempts. Please wait a few minutes and try again.');
    }
    const settings = await getSettings();
    if (data.payment_method === 'online' && !(settings.store.online_payment_enabled && onlinePaymentsAvailable())) {
      throw new UserError('Online payment is not available right now. Please choose Cash on Delivery.');
    }
    const ctx = await getAuth();
    const userId = ctx && !ctx.isAnonymous ? ctx.userId : null;
    const provider = data.payment_method === 'online' ? getActiveProvider() : null;

    const admin = createSupabaseAdmin();
    const { data: placed, error } = await admin.rpc('place_order', {
      p_input: {
        user_id: userId, email: data.email, phone: data.phone, name: data.name, address: data.address, city: data.city,
        province: data.province, postal_code: data.postal_code ?? '', country: settings.address.country || 'Pakistan', note: data.note ?? '',
        payment_method: data.payment_method, provider: provider?.key, coupon_code: data.coupon ?? '',
        items: data.items.map((i) => ({ variant_id: i.variantId, quantity: i.quantity })),
      },
    });
    if (error) {
      stockVariant = variantFromDbError(error.message) ?? undefined;
      const mapped = mapDbError(error.message);
      if (mapped) throw new UserError(mapped);
      throw error;
    }
    const order = placed as { order_id: string; order_number: string; total: number; currency: string };
    const token = makeOrderToken(order.order_number, data.email);
    const confirmUrl = `/order/${order.order_number}?t=${token}`;

    if (data.payment_method === 'online' && provider) {
      try {
        const session = await provider.createCheckout({
          id: order.order_id, orderNumber: order.order_number, amount: Number(order.total), currency: order.currency,
          email: data.email, phone: data.phone, name: data.name,
        });
        if (session.providerRef) {
          await admin.from('payments').update({ provider_ref: session.providerRef }).eq('order_id', order.order_id).eq('provider', provider.key);
        }
        return { redirectUrl: session.redirectUrl, orderNumber: order.order_number };
      } catch (e) {
        console.error('[checkout] gateway error', e);
        await admin.rpc('cancel_order', { p_order: order.order_id, p_actor: null, p_reason: 'Payment gateway unavailable' });
        throw new UserError('We could not start the online payment. Your order was not placed - please try again or choose Cash on Delivery.');
      }
    }
    return { redirectUrl: confirmUrl, orderNumber: order.order_number };
  });
  return stockVariant && !result.ok ? { ...result, outOfStockVariantId: stockVariant } : result;
}

export interface CheckoutPrefill {
  email: string | null; name: string | null; phone: string | null;
  addresses: { id: string; label: string | null; full_name: string; phone: string; address_line: string; city: string; province: string; postal_code: string | null; is_default: boolean }[];
}
export async function getCheckoutPrefill(): Promise<CheckoutPrefill | null> {
  const ctx = await getAuth();
  if (!ctx || ctx.isAnonymous) return null;
  const sb = await createSupabaseServer();
  const [{ data: profile }, { data: addresses }] = await Promise.all([
    sb.from('profiles').select('full_name,phone,email').eq('id', ctx.userId).maybeSingle(),
    sb.from('addresses').select('id,label,full_name,phone,address_line,city,province,postal_code,is_default').order('is_default', { ascending: false }),
  ]);
  return { email: ctx.email, name: profile?.full_name ?? ctx.fullName, phone: profile?.phone ?? null, addresses: addresses ?? [] };
}

export interface TrackedOrder {
  order_number: string; status: string; payment_status: string; payment_method: string; placed_at: string; currency: string;
  subtotal: number; discount_total: number; shipping_total: number; total: number;
  shipping_name: string; shipping_address: string; shipping_city: string; shipping_province: string;
  courier: string | null; tracking_number: string | null; tracking_url: string | null;
  items: { product_name: string; size: string | null; color: string | null; quantity: number; unit_price: number; line_total: number; image_url: string | null }[];
  events: { event_type: string; to_value: string | null; note: string | null; created_at: string }[];
  token: string;
}

/** Guest order lookup: order number + email must both match. Generic error + rate limit prevent enumeration. */
export async function trackOrderAction(_prev: unknown, formData: FormData): Promise<ActionResult<TrackedOrder>> {
  return runAction(async () => {
    const parsed = trackSchema.safeParse({ order_number: formData.get('order_number'), email: formData.get('email') });
    if (!parsed.success) throw new UserError(parsed.error.issues[0]?.message ?? 'Check your details.');
    const ip = await clientIp();
    if (!(await rateLimit(`track:${ip}`, 10, 600))) throw new UserError('Too many attempts. Please try again in a few minutes.');
    const admin = createSupabaseAdmin();
    const { data: o } = await admin.from('orders').select('*, order_items(*)')
      .eq('order_number', parsed.data.order_number).ilike('email', parsed.data.email).maybeSingle();
    if (!o) throw new UserError("We couldn't find an order matching those details.");
    const { data: events } = await admin.from('order_events').select('event_type,to_value,note,created_at').eq('order_id', o.id).order('created_at');
    return {
      order_number: o.order_number, status: o.status, payment_status: o.payment_status, payment_method: o.payment_method, placed_at: o.placed_at,
      currency: o.currency, subtotal: Number(o.subtotal), discount_total: Number(o.discount_total), shipping_total: Number(o.shipping_total), total: Number(o.total),
      shipping_name: o.shipping_name, shipping_address: o.shipping_address, shipping_city: o.shipping_city, shipping_province: o.shipping_province,
      courier: o.courier, tracking_number: o.tracking_number, tracking_url: o.tracking_url,
      items: (o.order_items ?? []).map((i: Record<string, unknown>) => ({
        product_name: i.product_name as string, size: i.size as string | null, color: i.color as string | null, quantity: i.quantity as number,
        unit_price: Number(i.unit_price), line_total: Number(i.line_total), image_url: i.image_url as string | null,
      })),
      events: events ?? [],
      token: makeOrderToken(o.order_number, o.email),
    };
  });
}

/** Customer cancels their own order while it is still pending. */
export async function cancelMyOrderAction(orderNumber: string): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const ctx = await requireUser();
    const admin = createSupabaseAdmin();
    const { data: o } = await admin.from('orders').select('id,status,user_id').eq('order_number', orderNumber).maybeSingle();
    if (!o || o.user_id !== ctx.userId) throw new UserError('Order not found.');
    if (o.status !== 'pending') throw new UserError('Only orders that have not been confirmed yet can be cancelled online. Please contact us.');
    const { error } = await admin.rpc('cancel_order', { p_order: o.id, p_actor: ctx.userId, p_reason: 'Cancelled by customer' });
    if (error) throw new UserError(mapDbError(error.message) ?? 'Could not cancel this order.');
    return undefined;
  }, 'Your order has been cancelled.');
}
