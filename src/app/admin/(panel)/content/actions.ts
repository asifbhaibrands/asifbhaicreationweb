'use server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { requireStaff } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { audit } from '@/lib/audit';
import { runAction, UserError, type ActionResult } from '@/lib/actions';
import { CONTENT_SCHEMAS, CONTENT_KEYS, type ContentKey } from '@/lib/validation/admin-catalog';
import { destroyOrphans } from '@/lib/cloudinary';

export async function saveContentAction(key: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireStaff('manage_content');
    if (!(CONTENT_KEYS as string[]).includes(key)) throw new UserError('Unknown content block.');
    const k = key as ContentKey;
    const data = CONTENT_SCHEMAS[k].parse(input);
    const db = createSupabaseAdmin();
    const { data: existing } = await db.from('website_content').select('content').eq('key', k).maybeSingle();
    const { error } = await db.from('website_content').upsert({ key: k, content: data, updated_by: ctx.userId }, { onConflict: 'key' });
    if (error) throw error;
    if (k === 'about') {
      await destroyOrphans([(existing?.content as { image_public_id?: string } | null)?.image_public_id], [(data as unknown as { image_public_id: string }).image_public_id]);
    }
    await audit(ctx, 'content.update', 'website_content', k);
    revalidateTag('content');
    revalidatePath('/admin/content');
    return undefined;
  }, 'Content saved');
}
