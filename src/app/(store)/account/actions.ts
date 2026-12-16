'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireUser } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { addressSchema, profileSchema } from '@/lib/validation/auth';
import { runAction, UserError, type ActionResult } from '@/lib/actions';

/** All account mutations take the user id from the verified session and scope every query to it. */

export async function updateProfileAction(input: unknown): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const ctx = await requireUser();
    const d = profileSchema.parse(input);
    const { error } = await createSupabaseAdmin().from('profiles').update({ full_name: d.full_name, phone: d.phone ?? null }).eq('id', ctx.userId);
    if (error) throw error;
    revalidatePath('/account');
    return undefined;
  }, 'Profile updated.');
}

export async function saveAddressAction(input: unknown): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const ctx = await requireUser();
    const d = addressSchema.parse(input);
    const admin = createSupabaseAdmin();
    const row = {
      label: d.label || null, full_name: d.full_name, phone: d.phone, address_line: d.address_line, city: d.city, province: d.province,
      postal_code: d.postal_code || null, country: d.country,
    };
    if (d.is_default) await admin.from('addresses').update({ is_default: false }).eq('user_id', ctx.userId);
    if (d.id) {
      const { data, error } = await admin.from('addresses').update({ ...row, is_default: d.is_default }).eq('id', d.id).eq('user_id', ctx.userId).select('id');
      if (error) throw error;
      if (!data?.length) throw new UserError('Address not found.');
    } else {
      const { count } = await admin.from('addresses').select('id', { count: 'exact', head: true }).eq('user_id', ctx.userId);
      if ((count ?? 0) >= 10) throw new UserError('You can save up to 10 addresses.');
      const { error } = await admin.from('addresses').insert({ ...row, user_id: ctx.userId, is_default: d.is_default || (count ?? 0) === 0 });
      if (error) throw error;
    }
    revalidatePath('/account/addresses');
    return undefined;
  }, 'Address saved.');
}

export async function deleteAddressAction(id: string): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const ctx = await requireUser();
    const { error } = await createSupabaseAdmin().from('addresses').delete().eq('id', z.string().uuid().parse(id)).eq('user_id', ctx.userId);
    if (error) throw error;
    revalidatePath('/account/addresses');
    return undefined;
  }, 'Address removed.');
}
