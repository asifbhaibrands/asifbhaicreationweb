import { notFound } from 'next/navigation';
import Link from 'next/link';
import { requirePageStaff } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { PageHeader } from '@/components/admin/page-header';
import { ProductForm, type ProductFormData } from '@/components/admin/products/product-form';
import { loadProductFormOptions } from '../form-data';

export const metadata = { title: 'Edit product' };

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageStaff('manage_products');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = createSupabaseAdmin();
  const [{ data: p }, options, { count: orderCount }, { data: pc }] = await Promise.all([
    db.from('products').select('*, product_images(*), product_variants(*)').eq('id', id).maybeSingle(),
    loadProductFormOptions(),
    db.from('order_items').select('id', { count: 'exact', head: true }).eq('product_id', id),
    db.from('product_collections').select('collection_id').eq('product_id', id),
  ]);
  if (!p) notFound();

  const initial: ProductFormData = {
    id: p.id, name: p.name, slug: p.slug, description: p.description ?? '', details: p.details ?? '', category_id: p.category_id,
    collection_ids: (pc ?? []).map((r) => r.collection_id as string),
    base_price: String(p.base_price), sale_price: p.sale_price == null ? '' : String(p.sale_price), sku: p.sku ?? '', status: p.status,
    is_new_arrival: p.is_new_arrival, is_best_seller: p.is_best_seller, is_featured: p.is_featured, size_guide: p.size_guide ?? '',
    seo_title: p.seo_title ?? '', seo_description: p.seo_description ?? '', keywords: (p.keywords as string[]) ?? [],
    images: [...(p.product_images as { url: string; public_id: string | null; alt_text: string | null; color: string | null; sort_order: number }[])]
      .sort((a, b) => a.sort_order - b.sort_order).map(({ url, public_id, alt_text, color }) => ({ url, public_id, alt_text, color })),
    variants: [...(p.product_variants as { id: string; sku: string; size: string | null; color: string | null; color_hex: string | null; price_override: number | null; stock_quantity: number; low_stock_threshold: number; is_active: boolean; created_at: string }[])]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((v) => ({ id: v.id, sku: v.sku, size: v.size ?? '', color: v.color ?? '', color_hex: v.color_hex ?? '', price_override: v.price_override == null ? '' : String(v.price_override), stock_quantity: v.stock_quantity, original_stock: v.stock_quantity, low_stock_threshold: v.low_stock_threshold, is_active: v.is_active })),
  };

  return (
    <>
      <PageHeader
        title={p.name}
        description={p.status === 'published' ? 'Published — visible in the shop.' : `Status: ${p.status}`}
        actions={p.status === 'published' ? <Link href={`/product/${p.slug}`} target="_blank" className="btn-outline">View in shop</Link> : undefined}
      />
      <ProductForm options={options} initial={initial} orderCount={orderCount ?? 0} />
    </>
  );
}
