import { NextResponse } from 'next/server';
import { quoteRequestSchema } from '@/lib/validation/cart';
import { quoteCart } from '@/lib/data/cart-quote';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** POST { items:[{variantId,quantity}], coupon? } -> authoritative prices, stock, shipping and totals computed from the database. */
export async function POST(req: Request) {
  const parsed = quoteRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid cart' }, { status: 400 });
  try {
    const quote = await quoteCart(parsed.data.items, parsed.data.coupon);
    return NextResponse.json(quote, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('[cart/price]', e);
    return NextResponse.json({ error: 'Could not price your bag' }, { status: 500 });
  }
}
