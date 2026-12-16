'use server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { z } from 'zod';
import { requireStaff } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { runAction, UserError } from '@/lib/actions';
import { audit } from '@/lib/audit';
import { stockAdjustInput, thresholdInput } from '@/lib/validation/admin-ops';

const done = () => { revalidatePath('/admin/inventory'); revalidatePath('/admin'); revalidateTag('catalog'); };

export async function adjustStock(input: unknown) {
  return runAction(async () => {
    const ctx = await requireStaff('manage_inventory');
    const v = stockAdjustInput.parse(input);
    const db = createSupabaseAdmin();
    let delta = v.value;
    if (v.mode === 'set') {
      if (v.value < 0) throw new UserError('Stock cannot be negative.');
      const { data } = await db.from('product_variants').select('stock_quantity').eq('id', v.variantId).maybeSingle();
      if (!data) throw new UserError('Variant not found.');
      delta = v.value - data.stock_quantity;
    }
    if (delta === 0) throw new UserError('No change: the stock already has that value.');
    const { data: balance, error } = await db.rpc('adjust_stock', {
      p_variant_id: v.variantId, p_delta: delta, p_reason: v.reason, p_note: v.note, p_actor: ctx.userId,
    });
    if (error) {
      if (/stock_quantity_check|violates check/.test(error.message)) throw new UserError('That adjustment would make stock negative.');
      throw error;
    }
    await audit(ctx, 'inventory.adjust', 'variant', v.variantId, { delta, reason: v.reason, note: v.note, balance });
    done();
    return { balance: Number(balance) };
  }, 'Stock updated');
}

export async function setLowStockThreshold(input: unknown) {
  return runAction(async () => {
    const ctx = await requireStaff('manage_inventory');
    const v = thresholdInput.parse(input);
    const { error } = await createSupabaseAdmin().from('product_variants').update({ low_stock_threshold: v.threshold }).eq('id', v.variantId);
    if (error) throw error;
    await audit(ctx, 'inventory.threshold', 'variant', v.variantId, { threshold: v.threshold });
    done();
  }, 'Low-stock threshold saved');
}

export interface MovementRow { id: string; delta: number; balance_after: number; reason: string; note: string | null; created_at: string; by: string | null }

export async function getVariantMovements(variantId: unknown) {
  return runAction(async () => {
    await requireStaff('manage_inventory');
    const id = z.string().uuid().parse(variantId);
    const db = createSupabaseAdmin();
    const { data } = await db.from('inventory_movements').select('id, delta, balance_after, reason, note, created_at, created_by').eq('variant_id', id).order('created_at', { ascending: false }).limit(50);
    const ids = [...new Set((data ?? []).map((m) => m.created_by).filter(Boolean))] as string[];
    const names: Record<string, string> = {};
    if (ids.length) {
      const { data: p } = await db.from('profiles').select('id, full_name, email').in('id', ids);
      (p ?? []).forEach((x) => { names[x.id] = x.full_name || x.email || 'Staff'; });
    }
    return (data ?? []).map((m): MovementRow => ({ id: m.id, delta: m.delta, balance_after: m.balance_after, reason: m.reason, note: m.note, created_at: m.created_at, by: m.created_by ? names[m.created_by] ?? 'Staff' : null }));
  });
}
