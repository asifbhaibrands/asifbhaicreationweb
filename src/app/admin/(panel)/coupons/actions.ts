'use server';
import { revalidatePath } from 'next/cache';
import { requireStaff } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { runAction, UserError } from '@/lib/actions';
import { audit } from '@/lib/audit';
import { couponInput, couponToggleInput } from '@/lib/validation/admin-ops';
import { z } from 'zod';

const done = () => revalidatePath('/admin/coupons');

export async function saveCoupon(input: unknown) {
  return runAction(async () => {
    const ctx = await requireStaff('manage_coupons');
    const { id, ...v } = couponInput.parse(input);
    const db = createSupabaseAdmin();
    if (id) {
      const { error } = await db.from('coupons').update(v).eq('id', id);
      if (error) throw error;
      await audit(ctx, 'coupon.update', 'coupon', id, { code: v.code });
    } else {
      const { data, error } = await db.from('coupons').insert(v).select('id').single();
      if (error) throw error;
      await audit(ctx, 'coupon.create', 'coupon', data.id, { code: v.code });
    }
    done();
  }, 'Coupon saved');
}

export async function toggleCoupon(input: unknown) {
  return runAction(async () => {
    const ctx = await requireStaff('manage_coupons');
    const v = couponToggleInput.parse(input);
    const { error } = await createSupabaseAdmin().from('coupons').update({ is_active: v.is_active }).eq('id', v.id);
    if (error) throw error;
    await audit(ctx, v.is_active ? 'coupon.activate' : 'coupon.deactivate', 'coupon', v.id);
    done();
  }, 'Coupon updated');
}

/** Coupons that were ever used are kept (history) and can only be deactivated. */
export async function deleteCoupon(input: unknown) {
  return runAction(async () => {
    const ctx = await requireStaff('manage_coupons');
    const id = z.string().uuid().parse(input);
    const db = createSupabaseAdmin();
    const { data: c } = await db.from('coupons').select('code, used_count').eq('id', id).maybeSingle();
    if (!c) throw new UserError('Coupon not found.');
    const { count } = await db.from('coupon_usages').select('id', { count: 'exact', head: true }).eq('coupon_id', id);
    if (c.used_count > 0 || (count ?? 0) > 0) throw new UserError('This coupon has been used, so it cannot be deleted. Deactivate it instead.');
    const { error } = await db.from('coupons').delete().eq('id', id);
    if (error) throw error;
    await audit(ctx, 'coupon.delete', 'coupon', id, { code: c.code });
    done();
  }, 'Coupon deleted');
}
