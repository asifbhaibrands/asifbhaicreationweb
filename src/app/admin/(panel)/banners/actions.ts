'use server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { requireStaff } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { audit } from '@/lib/audit';
import { runAction, UserError, type ActionResult } from '@/lib/actions';
import { bannerSchema } from '@/lib/validation/admin-catalog';
import { destroyOrphans } from '@/lib/cloudinary';

function invalidate() {
  revalidateTag('catalog');
  revalidatePath('/admin/banners');
}

export async function saveBannerAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const ctx = await requireStaff('manage_banners');
    const b = bannerSchema.parse(input);
    const db = createSupabaseAdmin();
    const row = {
      placement: b.placement, eyebrow: b.eyebrow, title: b.title, subtitle: b.subtitle, cta_label: b.cta_label, cta_url: b.cta_url,
      image_url: b.image?.url ?? null, image_public_id: b.image?.public_id ?? null, image_alt: b.image?.alt_text ?? null,
      mobile_image_url: b.mobile_image?.url ?? null, mobile_public_id: b.mobile_image?.public_id ?? null,
      text_theme: b.text_theme, sort_order: b.sort_order, is_active: b.is_active,
      starts_at: b.starts_at ? new Date(b.starts_at).toISOString() : null, ends_at: b.ends_at ? new Date(b.ends_at).toISOString() : null,
    };
    let id = b.id;
    let before: (string | null)[] = [];
    if (id) {
      const { data: ex } = await db.from('homepage_banners').select('image_public_id, mobile_public_id').eq('id', id).maybeSingle();
      if (!ex) throw new UserError('This banner no longer exists.');
      before = [ex.image_public_id as string | null, ex.mobile_public_id as string | null];
      const { error } = await db.from('homepage_banners').update(row).eq('id', id);
      if (error) throw error;
    } else {
      const { data, error } = await db.from('homepage_banners').insert(row).select('id').single();
      if (error) throw error;
      id = data.id as string;
    }
    await destroyOrphans(before, [row.image_public_id, row.mobile_public_id]);
    await audit(ctx, b.id ? 'banner.update' : 'banner.create', 'banner', id, { placement: b.placement, title: b.title });
    invalidate();
    return { id: id as string };
  }, 'Banner saved');
}

export async function toggleBannerAction(id: string, active: boolean): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireStaff('manage_banners');
    if (!/^[0-9a-f-]{36}$/.test(id)) throw new UserError('Invalid banner.');
    const { error } = await createSupabaseAdmin().from('homepage_banners').update({ is_active: !!active }).eq('id', id);
    if (error) throw error;
    await audit(ctx, active ? 'banner.activate' : 'banner.deactivate', 'banner', id);
    invalidate();
    return undefined;
  }, 'Banner updated');
}

export async function deleteBannerAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireStaff('manage_banners');
    const db = createSupabaseAdmin();
    const { data: b } = await db.from('homepage_banners').select('title, image_public_id, mobile_public_id').eq('id', id).maybeSingle();
    if (!b) throw new UserError('Banner not found.');
    const { error } = await db.from('homepage_banners').delete().eq('id', id);
    if (error) throw error;
    await destroyOrphans([b.image_public_id as string | null, b.mobile_public_id as string | null], []);
    await audit(ctx, 'banner.delete', 'banner', id, { title: b.title });
    invalidate();
    return undefined;
  }, 'Banner deleted');
}
