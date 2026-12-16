'use server';
import { revalidateTag } from 'next/cache';
import { requireUser } from '@/lib/auth/guards';
import { createSupabaseServer } from '@/lib/supabase/server';
import { reviewSchema } from '@/lib/validation/review';
import { rateLimit } from '@/lib/rate-limit';
import { runAction, UserError, type ActionResult } from '@/lib/actions';

/** Reviews are inserted with the customer's OWN session (RLS) and always start as 'pending' (DB trigger). */
export async function submitReviewAction(input: unknown): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const ctx = await requireUser();
    const data = reviewSchema.parse(input);
    if (!(await rateLimit(`review:${ctx.userId}`, 5, 3600))) throw new UserError('You are submitting reviews too quickly. Please try again later.');
    const sb = await createSupabaseServer();
    const { error } = await sb.from('reviews').insert({
      product_id: data.product_id, user_id: ctx.userId, author_name: ctx.fullName?.split(' ')[0] || 'Customer',
      rating: data.rating, title: data.title ?? null, body: data.body,
    });
    if (error) {
      if (error.code === '23505') throw new UserError('You have already reviewed this product.');
      throw error;
    }
    revalidateTag('catalog');
    return undefined;
  }, 'Thank you! Your review will appear once it has been approved.');
}
