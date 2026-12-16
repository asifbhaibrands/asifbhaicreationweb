'use server';
import { revalidatePath } from 'next/cache';
import { requireStaff } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { runAction } from '@/lib/actions';
import { audit } from '@/lib/audit';
import { customerNotesInput, customerStatusInput } from '@/lib/validation/admin-ops';

export async function setCustomerStatus(input: unknown) {
  return runAction(async () => {
    const ctx = await requireStaff('manage_customers');
    const v = customerStatusInput.parse(input);
    const { error } = await createSupabaseAdmin().from('customers').update({ status: v.status }).eq('id', v.customerId);
    if (error) throw error;
    await audit(ctx, v.status === 'blocked' ? 'customer.block' : 'customer.unblock', 'customer', v.customerId);
    revalidatePath(`/admin/customers/${v.customerId}`); revalidatePath('/admin/customers');
  }, 'Account status updated');
}

export async function saveCustomerNotes(input: unknown) {
  return runAction(async () => {
    const ctx = await requireStaff('manage_customers');
    const v = customerNotesInput.parse(input);
    const { error } = await createSupabaseAdmin().from('customers').update({ notes: v.notes }).eq('id', v.customerId);
    if (error) throw error;
    await audit(ctx, 'customer.notes', 'customer', v.customerId);
    revalidatePath(`/admin/customers/${v.customerId}`);
  }, 'Notes saved');
}
