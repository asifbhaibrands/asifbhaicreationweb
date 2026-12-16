'use server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { requireStaff } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { audit } from '@/lib/audit';
import { runAction, UserError, type ActionResult } from '@/lib/actions';
import { productSchema, type ProductInput } from '@/lib/validation/admin-catalog';
import { destroyOrphans } from '@/lib/cloudinary';

function invalidate() {
  revalidateTag('catalog');
  revalidatePath('/admin/products');
}

async function ensureUnique(table: 'products', column: 'slug', value: string, excludeId: string | undefined, message: string) {
  let q = createSupabaseAdmin().from(table).select('id').ilike(column, value).limit(1);
  if (excludeId) q = q.neq('id', excludeId);
  const { data } = await q;
  if (data && data.length) throw new UserError(message);
}

export async function saveProductAction(input: ProductInput): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const ctx = await requireStaff('manage_products');
    const p = productSchema.parse(input);
    const db = createSupabaseAdmin();

    await ensureUnique('products', 'slug', p.slug, p.id, 'That URL slug is already used by another product.');
    if (p.sku) {
      let q = db.from('products').select('id').ilike('sku', p.sku).limit(1);
      if (p.id) q = q.neq('id', p.id);
      const { data } = await q;
      if (data?.length) throw new UserError('That product SKU is already used by another product.');
    }

    // validate referenced category / collections exist (never trust ids from the browser)
    if (p.category_id) {
      const { data } = await db.from('categories').select('id').eq('id', p.category_id).maybeSingle();
      if (!data) throw new UserError('The selected category no longer exists.');
    }
    if (p.collection_ids.length) {
      const { data } = await db.from('collections').select('id').in('id', p.collection_ids);
      if ((data?.length ?? 0) !== p.collection_ids.length) throw new UserError('One of the selected collections no longer exists.');
    }

    const row = {
      name: p.name, slug: p.slug, description: p.description, details: p.details, category_id: p.category_id,
      base_price: p.base_price, sale_price: p.sale_price, sku: p.sku, status: p.status,
      is_new_arrival: p.is_new_arrival, is_best_seller: p.is_best_seller, is_featured: p.is_featured,
      size_guide: p.size_guide, seo_title: p.seo_title, seo_description: p.seo_description, keywords: p.keywords,
    };

    let productId = p.id;
    let beforeImageIds: string[] = [];
    let existingVariants: { id: string; stock_quantity: number }[] = [];

    if (productId) {
      const { data: existing } = await db.from('products').select('id').eq('id', productId).maybeSingle();
      if (!existing) throw new UserError('This product no longer exists.');
      const { error } = await db.from('products').update(row).eq('id', productId);
      if (error) throw error;
      const [{ data: imgs }, { data: vars }] = await Promise.all([
        db.from('product_images').select('public_id').eq('product_id', productId),
        db.from('product_variants').select('id, stock_quantity').eq('product_id', productId),
      ]);
      beforeImageIds = (imgs ?? []).map((i) => i.public_id as string).filter(Boolean);
      existingVariants = vars ?? [];
    } else {
      const { data, error } = await db.from('products').insert(row).select('id').single();
      if (error) throw error;
      productId = data.id as string;
    }

    // ---- images (replace set; orphaned Cloudinary assets are removed after a successful save)
    await db.from('product_images').delete().eq('product_id', productId);
    if (p.images.length) {
      const { error } = await db.from('product_images').insert(
        p.images.map((img, i) => ({ product_id: productId, url: img.url, public_id: img.public_id, alt_text: img.alt_text, color: img.color ?? null, sort_order: i })),
      );
      if (error) throw error;
    }

    // ---- collections
    await db.from('product_collections').delete().eq('product_id', productId);
    if (p.collection_ids.length) {
      const { error } = await db.from('product_collections').insert(p.collection_ids.map((collection_id) => ({ product_id: productId, collection_id })));
      if (error) throw error;
    }

    // ---- variants
    const existingMap = new Map(existingVariants.map((v) => [v.id, v.stock_quantity]));
    const submittedIds = new Set(p.variants.filter((v) => v.id).map((v) => v.id as string));
    for (const id of submittedIds) {
      if (!existingMap.has(id)) throw new UserError('A variant in the form does not belong to this product. Reload the page and try again.');
    }
    const removed = existingVariants.filter((v) => !submittedIds.has(v.id)).map((v) => v.id);
    if (removed.length) {
      const { error } = await db.from('product_variants').delete().in('id', removed);
      if (error) throw error;
    }

    for (const v of p.variants) {
      const fields = {
        sku: v.sku, size: v.size, color: v.color, color_hex: v.color_hex, price_override: v.price_override,
        low_stock_threshold: v.low_stock_threshold, is_active: v.is_active,
      };
      if (v.id) {
        const { error } = await db.from('product_variants').update(fields).eq('id', v.id);
        if (error) throw error;
        // stock changes go through adjust_stock so every movement is logged; applied as a DELTA against the stock
        // the editor saw, so sales that happened while the form was open are preserved.
        const baseline = v.original_stock ?? (existingMap.get(v.id) as number);
        const delta = v.stock_quantity - baseline;
        if (delta !== 0) {
          const { error: e2 } = await db.rpc('adjust_stock', {
            p_variant_id: v.id, p_delta: delta, p_reason: 'correction', p_note: 'Edited in product form', p_actor: ctx.userId,
            p_reference_type: null, p_reference_id: null,
          });
          if (e2) throw new UserError(/stock_quantity_check|violates check/.test(e2.message) ? `Stock for ${v.sku} would become negative because of recent sales. Reload and review the stock.` : e2.message);
        }
      } else {
        const { data, error } = await db.from('product_variants').insert({ ...fields, product_id: productId, stock_quantity: 0 }).select('id').single();
        if (error) throw error;
        if (v.stock_quantity > 0) {
          const { error: e2 } = await db.rpc('adjust_stock', {
            p_variant_id: data.id, p_delta: v.stock_quantity, p_reason: 'initial', p_note: 'Initial stock', p_actor: ctx.userId,
            p_reference_type: null, p_reference_id: null,
          });
          if (e2) throw e2;
        }
      }
    }

    await destroyOrphans(beforeImageIds, p.images.map((i) => i.public_id));
    await audit(ctx, p.id ? 'product.update' : 'product.create', 'product', productId, { name: p.name, status: p.status, variants: p.variants.length });
    invalidate();
    revalidatePath(`/admin/products/${productId}`);
    return { id: productId as string };
  }, 'Product saved');
}

export async function setProductStatusAction(id: string, status: 'draft' | 'published' | 'archived'): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireStaff('manage_products');
    if (!['draft', 'published', 'archived'].includes(status)) throw new UserError('Invalid status');
    const db = createSupabaseAdmin();
    if (status === 'published') {
      const { count } = await db.from('product_variants').select('id', { count: 'exact', head: true }).eq('product_id', id).eq('is_active', true);
      if (!count) throw new UserError('Add at least one active variant before publishing.');
    }
    const { error } = await db.from('products').update({ status }).eq('id', id);
    if (error) throw error;
    await audit(ctx, `product.${status}`, 'product', id);
    invalidate();
    return undefined;
  }, status === 'published' ? 'Product published' : status === 'draft' ? 'Product unpublished' : 'Product archived');
}

export async function bulkSetProductStatusAction(ids: string[], status: 'draft' | 'published'): Promise<ActionResult<{ updated: number; skipped: number }>> {
  return runAction(async () => {
    const ctx = await requireStaff('manage_products');
    const list = [...new Set(ids)].filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, 200);
    if (!list.length) throw new UserError('Select at least one product.');
    const db = createSupabaseAdmin();
    let target = list;
    if (status === 'published') {
      const { data } = await db.from('product_variants').select('product_id').in('product_id', list).eq('is_active', true);
      const ok = new Set((data ?? []).map((r) => r.product_id as string));
      target = list.filter((x) => ok.has(x));
    }
    if (target.length) {
      const { error } = await db.from('products').update({ status }).in('id', target);
      if (error) throw error;
    }
    await audit(ctx, `product.bulk_${status}`, 'product', null, { ids: target });
    invalidate();
    return { updated: target.length, skipped: list.length - target.length };
  }, 'Products updated');
}

export async function deleteProductAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireStaff('manage_products');
    const db = createSupabaseAdmin();
    const [{ data: product }, { data: imgs }] = await Promise.all([
      db.from('products').select('name').eq('id', id).maybeSingle(),
      db.from('product_images').select('public_id').eq('product_id', id),
    ]);
    if (!product) throw new UserError('Product not found.');
    const { error } = await db.from('products').delete().eq('id', id);
    if (error) throw error;
    await destroyOrphans((imgs ?? []).map((i) => i.public_id as string), []);
    await audit(ctx, 'product.delete', 'product', id, { name: product.name });
    invalidate();
    return undefined;
  }, 'Product deleted');
}
