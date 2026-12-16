import { NextResponse } from 'next/server';
import { z } from 'zod';
import { cartItemsSchema } from '@/lib/validation/cart';
import { quoteCart } from '@/lib/data/cart-quote';
import { clientIp, rateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({ code: z.string().trim().min(1).max(40), items: cartItemsSchema.min(1) });

/** Validates a coupon against the cart on the server (rate limited to stop code guessing). Preview only. */
export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ valid: false, error: 'Enter a coupon code.' }, { status: 400 });
  const ip = await clientIp();
  if (!(await rateLimit(`coupon:${ip}`, 15, 300))) {
    return NextResponse.json({ valid: false, error: 'Too many attempts. Please wait a few minutes.' }, { status: 429 });
  }
  const quote = await quoteCart(parsed.data.items, parsed.data.code);
  if (!quote.coupon) return NextResponse.json({ valid: false, error: quote.couponError ?? 'That coupon code is not valid.' });
  return NextResponse.json({ valid: true, code: quote.coupon.code, discount: quote.coupon.discount });
}
