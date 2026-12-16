'use server';
import { revalidatePath } from 'next/cache';
import { requireStaff } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { runAction } from '@/lib/actions';
import { audit } from '@/lib/audit';
import {
  cancelOrderInput, orderNoteInput, orderStatusInput, paymentStatusInput, refundOrderInput, trackingInput,
} from '@/lib/validation/admin-ops';

const done = (id: string) => { revalidatePath(`/admin/orders/${id}`); revalidatePath('/admin/orders'); revalidatePath('/admin'); };

/** The database function enforces the allowed transitions and (for 'cancelled') restores stock + coupon use. */
export async function updateOrderStatus(input: unknown) {
  return runAction(async () => {
    const ctx = await requireStaff('manage_orders');
    const v = orderStatusInput.parse(input);
    const { error } = await createSupabaseAdmin().rpc('set_order_status', { p_order: v.orderId, p_new: v.status, p_actor: ctx.userId, p_note: v.note });
    if (error) throw error;
    await audit(ctx, 'order.status', 'order', v.orderId, { status: v.status, note: v.note });
    done(v.orderId);
  }, 'Order status updated');
}

export async function updatePaymentStatus(input: unknown) {
  return runAction(async () => {
    const ctx = await requireStaff('manage_orders');
    const v = paymentStatusInput.parse(input);
    const { error } = await createSupabaseAdmin().rpc('set_payment_status', { p_order: v.orderId, p_new: v.status, p_actor: ctx.userId, p_note: v.note });
    if (error) throw error;
    await audit(ctx, 'order.payment_status', 'order', v.orderId, { status: v.status, note: v.note });
    done(v.orderId);
  }, 'Payment status updated');
}

export async function cancelOrder(input: unknown) {
  return runAction(async () => {
    const ctx = await requireStaff('manage_orders');
    const v = cancelOrderInput.parse(input);
    const { error } = await createSupabaseAdmin().rpc('cancel_order', { p_order: v.orderId, p_actor: ctx.userId, p_reason: v.reason });
    if (error) throw error;
    await audit(ctx, 'order.cancel', 'order', v.orderId, { reason: v.reason });
    done(v.orderId);
  }, 'Order cancelled and stock restored');
}

/** Records a refund only. The money itself is returned manually / in the payment gateway dashboard. */
export async function refundOrder(input: unknown) {
  return runAction(async () => {
    const ctx = await requireStaff('manage_orders');
    const v = refundOrderInput.parse(input);
    const { error } = await createSupabaseAdmin().rpc('set_payment_status', { p_order: v.orderId, p_new: 'refunded', p_actor: ctx.userId, p_note: v.note ?? 'Refund recorded' });
    if (error) throw error;
    await audit(ctx, 'order.refund_recorded', 'order', v.orderId, { note: v.note });
    done(v.orderId);
  }, 'Refund recorded');
}

export async function updateTracking(input: unknown) {
  return runAction(async () => {
    const ctx = await requireStaff('manage_orders');
    const v = trackingInput.parse(input);
    const db = createSupabaseAdmin();
    const { error } = await db.from('orders').update({ courier: v.courier, tracking_number: v.trackingNumber, tracking_url: v.trackingUrl }).eq('id', v.orderId);
    if (error) throw error;
    await db.from('order_events').insert({
      order_id: v.orderId, event_type: 'tracking_updated', actor_id: ctx.userId,
      note: [v.courier, v.trackingNumber].filter(Boolean).join(' · ') || 'Tracking cleared',
    });
    await audit(ctx, 'order.tracking', 'order', v.orderId, { courier: v.courier, tracking: v.trackingNumber });
    done(v.orderId);
  }, 'Tracking saved');
}

export async function addOrderNote(input: unknown) {
  return runAction(async () => {
    const ctx = await requireStaff(['manage_orders']);
    const v = orderNoteInput.parse(input);
    const { error } = await createSupabaseAdmin().from('order_notes').insert({ order_id: v.orderId, body: v.body, author_id: ctx.userId });
    if (error) throw error;
    await audit(ctx, 'order.note', 'order', v.orderId);
    done(v.orderId);
  }, 'Note added');
}
