import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { wishlistIdsSchema } from '@/lib/validation/cart';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** POST { ids } -> display data for wishlisted products (published only). */
export async function POST(req: Request) {
  const parsed = z.object({ ids: wishlistIdsSchema }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  if (!parsed.data.ids.length) return NextResponse.json({ products: [] });
  const { data } = await createSupabaseAdmin().from('products')
    .select('id,name,slug,base_price,sale_price, product_images(url,alt_text,sort_order), product_variants(id,stock_quantity,is_active)')
    .in('id', parsed.data.ids).eq('status', 'published');
  type Row = { id: string; name: string; slug: string; base_price: number; sale_price: number | null; product_images: { url: string; alt_text: string | null; sort_order: number }[]; product_variants: { id: string; stock_quantity: number; is_active: boolean }[] };
  const products = ((data ?? []) as unknown as Row[]).map((p) => {
    const vs = p.product_variants.filter((v) => v.is_active);
    const inStock = vs.filter((v) => v.stock_quantity > 0);
    const img = [...p.product_images].sort((a, b) => a.sort_order - b.sort_order)[0];
    return {
      id: p.id, name: p.name, slug: p.slug, price: Number(p.sale_price ?? p.base_price), compareAt: p.sale_price != null ? Number(p.base_price) : null,
      image: img?.url ?? null, alt: img?.alt_text ?? null, soldOut: inStock.length === 0,
      // a product with exactly one purchasable option can be moved to the bag directly
      variantId: vs.length === 1 && inStock.length === 1 ? inStock[0].id : null,
    };
  });
  return NextResponse.json({ products }, { headers: { 'Cache-Control': 'no-store' } });
}
