'use server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { z } from 'zod';
import { requireStaff } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { runAction, UserError } from '@/lib/actions';
import { audit } from '@/lib/audit';
import { reviewStatusInput } from '@/lib/validation/admin-ops';

const done = () => { revalidatePath('/admin/reviews'); revalidateTag('catalog'); };

export async function setReviewStatus(input: unknown) {
  return runAction(async () => {
    const ctx = await requireStaff('manage_products');
    const v = reviewStatusInput.parse(input);
    const db = createSupabaseAdmin();
    const { data, error } = await db.from('reviews').update({ status: v.status }).eq('id', v.id).select('product_id').maybeSingle();
    if (error) throw error;
    if (!data) throw new UserError('Review not found.');
    await db.rpc('refresh_product_rating', { p_product: data.product_id });
    await audit(ctx, `review.${v.status}`, 'review', v.id);
    done();
  }, 'Review updated');
}

export async function deleteReview(input: unknown) {
  return runAction(async () => {
    const ctx = await requireStaff('manage_products');
    const id = z.string().uuid().parse(input);
    const db = createSupabaseAdmin();
    const { data } = await db.from('reviews').select('product_id').eq('id', id).maybeSingle();
    if (!data) throw new UserError('Review not found.');
    const { error } = await db.from('reviews').delete().eq('id', id);
    if (error) throw error;
    await db.rpc('refresh_product_rating', { p_product: data.product_id });
    await audit(ctx, 'review.delete', 'review', id);
    done();
  }, 'Review deleted');
}
