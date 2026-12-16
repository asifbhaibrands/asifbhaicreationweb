import 'server-only';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { getSettings } from '@/lib/settings';
import { mapDbError } from '@/lib/actions';
import type { CartLineInput } from '@/lib/validation/cart';

export interface QuoteLine {
  variantId: string; productId: string; slug: string; name: string; size: string | null; color: string | null; sku: string;
  image: string | null; unitPrice: number; compareAt: number | null; quantity: number; requestedQuantity: number; stock: number;
  available: boolean; lineTotal: number;
}
export interface CartQuote {
  lines: QuoteLine[]; subtotal: number; discount: number; shipping: number; total: number;
  coupon: { code: string; discount: number } | null; couponError: string | null; freeShippingRemaining: number | null;
}

/**
 * Prices a cart entirely from the database (client prices are never accepted).
 * Shipping rule mirrors SQL public.compute_shipping(). The coupon here is a PREVIEW - place_order() re-validates it.
 */
export async function quoteCart(items: CartLineInput[], couponCode?: string | null, email?: string | null): Promise<CartQuote> {
  const admin = createSupabaseAdmin();
  const merged = new Map<string, number>();
  items.forEach((i) => merged.set(i.variantId, Math.min(20, (merged.get(i.variantId) ?? 0) + i.quantity)));
  const ids = [...merged.keys()];

  const lines: QuoteLine[] = [];
  if (ids.length) {
    const { data } = await admin.from('product_variants')
      .select('id,sku,size,color,price_override,stock_quantity,is_active, products!inner(id,name,slug,base_price,sale_price,status, product_images(url,sort_order,color))')
      .in('id', ids);
    type Row = {
      id: string; sku: string; size: string | null; color: string | null; price_override: number | null; stock_quantity: number; is_active: boolean;
      products: { id: string; name: string; slug: string; base_price: number; sale_price: number | null; status: string; product_images: { url: string; sort_order: number; color: string | null }[] };
    };
    const rows = new Map(((data ?? []) as unknown as Row[]).map((r) => [r.id, r]));
    for (const id of ids) {
      const r = rows.get(id);
      const requested = merged.get(id)!;
      if (!r) continue; // variant deleted: silently dropped from the bag
      const p = r.products;
      const available = r.is_active && p.status === 'published' && r.stock_quantity > 0;
      const qty = available ? Math.min(requested, r.stock_quantity) : requested;
      const unit = Number(r.price_override ?? p.sale_price ?? p.base_price);
      const base = r.price_override == null && p.sale_price != null ? Number(p.base_price) : null;
      const imgs = [...p.product_images].sort((a, b) => a.sort_order - b.sort_order);
      const img = imgs.find((i) => i.color && r.color && i.color.toLowerCase() === r.color.toLowerCase()) ?? imgs[0];
      lines.push({
        variantId: id, productId: p.id, slug: p.slug, name: p.name, size: r.size, color: r.color, sku: r.sku, image: img?.url ?? null,
        unitPrice: unit, compareAt: base, quantity: qty, requestedQuantity: requested, stock: r.stock_quantity, available,
        lineTotal: available ? unit * qty : 0,
      });
    }
  }

  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  let discount = 0;
  let coupon: CartQuote['coupon'] = null;
  let couponError: string | null = null;
  if (couponCode && subtotal > 0) {
    const { data } = await admin.rpc('compute_coupon', { p_code: couponCode, p_subtotal: subtotal, p_email: email ?? null, p_lock: false });
    const r = data as { valid: boolean; error?: string; discount?: number; code?: string } | null;
    if (r?.valid) { discount = Number(r.discount ?? 0); coupon = { code: String(r.code), discount }; }
    else couponError = mapDbError(r?.error ?? 'COUPON_INVALID') ?? 'That coupon code is not valid.';
  }

  const { store } = await getSettings();
  const after = subtotal - discount;
  const threshold = store.free_shipping_threshold;
  const shipping = subtotal === 0 ? 0 : threshold != null && after >= threshold ? 0 : Number(store.default_shipping ?? 0);
  const freeShippingRemaining = subtotal > 0 && threshold != null && after < threshold ? threshold - after : null;
  return { lines, subtotal, discount, shipping, total: after + shipping, coupon, couponError, freeShippingRemaining };
}
