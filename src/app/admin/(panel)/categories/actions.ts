'use server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { requireStaff } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { audit } from '@/lib/audit';
import { runAction, UserError, type ActionResult } from '@/lib/actions';
import { categorySchema, collectionSchema } from '@/lib/validation/admin-catalog';
import { destroyOrphans } from '@/lib/cloudinary';

function invalidate(path: string) {
  revalidateTag('catalog');
  revalidatePath(path);
}

async function slugTaken(table: 'categories' | 'collections', slug: string, excludeId?: string) {
  let q = createSupabaseAdmin().from(table).select('id').eq('slug', slug).limit(1);
  if (excludeId) q = q.neq('id', excludeId);
  const { data } = await q;
  return !!data?.length;
}

export async function saveCategoryAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const ctx = await requireStaff('manage_categories');
    const c = categorySchema.parse(input);
    const db = createSupabaseAdmin();
    if (await slugTaken('categories', c.slug, c.id)) throw new UserError('That URL slug is already used by another category.');

    if (c.parent_id) {
      if (c.parent_id === c.id) throw new UserError('A category cannot be its own parent.');
      const { data: all } = await db.from('categories').select('id, parent_id');
      const parentOf = new Map((all ?? []).map((r) => [r.id as string, r.parent_id as string | null]));
      if (!parentOf.has(c.parent_id)) throw new UserError('The selected parent category no longer exists.');
      // walk up from the proposed parent: reaching this category would create a loop
      let cur: string | null = c.parent_id;
      for (let i = 0; cur && i < 50; i++) {
        if (cur === c.id) throw new UserError('A category cannot be moved under one of its own sub-categories.');
        cur = parentOf.get(cur) ?? null;
      }
    }

    const row = {
      name: c.name, slug: c.slug, parent_id: c.parent_id, description: c.description,
      image_url: c.image?.url ?? null, image_public_id: c.image?.public_id ?? null, image_alt: c.image?.alt_text ?? null,
      seo_title: c.seo_title, seo_description: c.seo_description, keywords: c.keywords, sort_order: c.sort_order, is_visible: c.is_visible,
    };
    let id = c.id;
    let before: string | null = null;
    if (id) {
      const { data: ex } = await db.from('categories').select('image_public_id').eq('id', id).maybeSingle();
      if (!ex) throw new UserError('This category no longer exists.');
      before = ex.image_public_id as string | null;
      const { error } = await db.from('categories').update(row).eq('id', id);
      if (error) throw error;
    } else {
      const { data, error } = await db.from('categories').insert(row).select('id').single();
      if (error) throw error;
      id = data.id as string;
    }
    await destroyOrphans([before], [row.image_public_id]);
    await audit(ctx, c.id ? 'category.update' : 'category.create', 'category', id, { name: c.name });
    invalidate('/admin/categories');
    return { id: id as string };
  }, 'Category saved');
}

export async function deleteCategoryAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireStaff('manage_categories');
    const db = createSupabaseAdmin();
    const { data: cat } = await db.from('categories').select('name, image_public_id').eq('id', id).maybeSingle();
    if (!cat) throw new UserError('Category not found.');
    const { error } = await db.from('categories').delete().eq('id', id);
    if (error) throw error;
    await destroyOrphans([cat.image_public_id as string | null], []);
    await audit(ctx, 'category.delete', 'category', id, { name: cat.name });
    invalidate('/admin/categories');
    return undefined;
  }, 'Category deleted. Its products are now uncategorised.');
}

export async function saveCollectionAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const ctx = await requireStaff('manage_categories');
    const c = collectionSchema.parse(input);
    const db = createSupabaseAdmin();
    if (await slugTaken('collections', c.slug, c.id)) throw new UserError('That URL slug is already used by another collection.');
    if (c.product_ids.length) {
      const { data } = await db.from('products').select('id').in('id', c.product_ids);
      if ((data?.length ?? 0) !== c.product_ids.length) throw new UserError('One of the selected products no longer exists.');
    }
    const row = {
      name: c.name, slug: c.slug, description: c.description,
      banner_url: c.banner?.url ?? null, banner_public_id: c.banner?.public_id ?? null, banner_alt: c.banner?.alt_text ?? null,
      seo_title: c.seo_title, seo_description: c.seo_description, keywords: c.keywords, sort_order: c.sort_order,
      is_featured: c.is_featured, is_visible: c.is_visible,
    };
    let id = c.id;
    let before: string | null = null;
    if (id) {
      const { data: ex } = await db.from('collections').select('banner_public_id').eq('id', id).maybeSingle();
      if (!ex) throw new UserError('This collection no longer exists.');
      before = ex.banner_public_id as string | null;
      const { error } = await db.from('collections').update(row).eq('id', id);
      if (error) throw error;
    } else {
      const { data, error } = await db.from('collections').insert(row).select('id').single();
      if (error) throw error;
      id = data.id as string;
    }
    const del = await db.from('product_collections').delete().eq('collection_id', id);
    if (del.error) throw del.error;
    if (c.product_ids.length) {
      const { error } = await db.from('product_collections').insert(c.product_ids.map((product_id, i) => ({ product_id, collection_id: id, sort_order: i })));
      if (error) throw error;
    }
    await destroyOrphans([before], [row.banner_public_id]);
    await audit(ctx, c.id ? 'collection.update' : 'collection.create', 'collection', id, { name: c.name, products: c.product_ids.length });
    invalidate('/admin/collections');
    return { id: id as string };
  }, 'Collection saved');
}

export async function deleteCollectionAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireStaff('manage_categories');
    const db = createSupabaseAdmin();
    const { data: col } = await db.from('collections').select('name, banner_public_id').eq('id', id).maybeSingle();
    if (!col) throw new UserError('Collection not found.');
    const { error } = await db.from('collections').delete().eq('id', id);
    if (error) throw error;
    await destroyOrphans([col.banner_public_id as string | null], []);
    await audit(ctx, 'collection.delete', 'collection', id, { name: col.name });
    invalidate('/admin/collections');
    return undefined;
  }, 'Collection deleted');
}
