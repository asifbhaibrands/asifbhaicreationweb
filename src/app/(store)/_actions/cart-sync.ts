'use server';
import { requireUser } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { cartItemsSchema, wishlistIdsSchema, type CartLineInput } from '@/lib/validation/cart';
import { runAction, type ActionResult } from '@/lib/actions';

/** Cart/wishlist persistence for signed-in customers. The user id always comes from the verified session. */

async function loadCart(userId: string): Promise<CartLineInput[]> {
  const admin = createSupabaseAdmin();
  const { data: cart } = await admin.from('carts').select('id').eq('user_id', userId).maybeSingle();
  if (!cart) return [];
  const { data } = await admin.from('cart_items').select('variant_id,quantity').eq('cart_id', cart.id);
  return (data ?? []).map((r) => ({ variantId: r.variant_id as string, quantity: r.quantity as number }));
}

async function replaceCart(userId: string, items: CartLineInput[]): Promise<CartLineInput[]> {
  const admin = createSupabaseAdmin();
  // keep only variants that still exist
  const ids = items.map((i) => i.variantId);
  const { data: existing } = ids.length ? await admin.from('product_variants').select('id').in('id', ids) : { data: [] };
  const ok = new Set((existing ?? []).map((r) => r.id as string));
  const clean = items.filter((i) => ok.has(i.variantId));

  const { data: cart, error } = await admin.from('carts').upsert({ user_id: userId }, { onConflict: 'user_id' }).select('id').single();
  if (error || !cart) throw error ?? new Error('cart');
  await admin.from('cart_items').delete().eq('cart_id', cart.id);
  if (clean.length) await admin.from('cart_items').insert(clean.map((i) => ({ cart_id: cart.id, variant_id: i.variantId, quantity: i.quantity })));
  return clean;
}

/** Merge the browser cart into the saved cart (max quantity per variant) and return the merged result. */
export async function syncCartAction(local: unknown): Promise<ActionResult<CartLineInput[]>> {
  return runAction(async () => {
    const ctx = await requireUser();
    const items = cartItemsSchema.parse(local);
    const server = await loadCart(ctx.userId);
    const m = new Map<string, number>();
    [...server, ...items].forEach((i) => m.set(i.variantId, Math.max(m.get(i.variantId) ?? 0, i.quantity)));
    return replaceCart(ctx.userId, [...m].map(([variantId, quantity]) => ({ variantId, quantity })));
  });
}

export async function saveCartAction(items: unknown): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const ctx = await requireUser();
    await replaceCart(ctx.userId, cartItemsSchema.parse(items));
    return undefined;
  });
}

async function loadWishlist(userId: string): Promise<string[]> {
  const admin = createSupabaseAdmin();
  const { data: w } = await admin.from('wishlists').select('id').eq('user_id', userId).maybeSingle();
  if (!w) return [];
  const { data } = await admin.from('wishlist_items').select('product_id').eq('wishlist_id', w.id);
  return (data ?? []).map((r) => r.product_id as string);
}
async function replaceWishlist(userId: string, ids: string[]): Promise<string[]> {
  const admin = createSupabaseAdmin();
  const { data: existing } = ids.length ? await admin.from('products').select('id').in('id', ids).eq('status', 'published') : { data: [] };
  const ok = new Set((existing ?? []).map((r) => r.id as string));
  const clean = [...new Set(ids)].filter((i) => ok.has(i));
  const { data: w, error } = await admin.from('wishlists').upsert({ user_id: userId }, { onConflict: 'user_id' }).select('id').single();
  if (error || !w) throw error ?? new Error('wishlist');
  await admin.from('wishlist_items').delete().eq('wishlist_id', w.id);
  if (clean.length) await admin.from('wishlist_items').insert(clean.map((product_id) => ({ wishlist_id: w.id, product_id })));
  return clean;
}

export async function syncWishlistAction(local: unknown): Promise<ActionResult<string[]>> {
  return runAction(async () => {
    const ctx = await requireUser();
    const ids = wishlistIdsSchema.parse(local);
    const server = await loadWishlist(ctx.userId);
    return replaceWishlist(ctx.userId, [...new Set([...server, ...ids])]);
  });
}
export async function saveWishlistAction(ids: unknown): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const ctx = await requireUser();
    await replaceWishlist(ctx.userId, wishlistIdsSchema.parse(ids));
    return undefined;
  });
}
