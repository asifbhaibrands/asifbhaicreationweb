'use client';
import { useState, useTransition } from 'react';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { ConfirmButton } from '@/components/ui/confirm-button';
import { useToast } from '@/components/ui/toast';
import { Alert } from '@/components/ui/feedback';
import { updateOrderStatus, updatePaymentStatus, cancelOrder, refundOrder, updateTracking, addOrderNote } from '@/app/admin/(panel)/orders/actions';
import type { ActionResult } from '@/lib/actions';

/** UI mirror of the database rules in set_order_status(); the database remains the authority. */
const NEXT: Record<string, string[]> = { pending: ['confirmed'], confirmed: ['processing'], processing: ['shipped'], shipped: ['delivered'], delivered: [], cancelled: [] };
const CANCELLABLE = ['pending', 'confirmed', 'processing'];

function useRun() {
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const run = <T,>(fn: () => Promise<ActionResult<T>>, after?: () => void) =>
    start(async () => { const r = await fn(); toast(r.ok ? (r.message ?? 'Saved') : r.error, r.ok ? 'success' : 'error'); if (r.ok) after?.(); });
  return { pending, run };
}

export function OrderActions({ order, canManage }: {
  order: { id: string; status: string; payment_status: string; payment_method: string; courier: string | null; tracking_number: string | null; tracking_url: string | null };
  canManage: boolean;
}) {
  const { pending, run } = useRun();
  const next = NEXT[order.status] ?? [];
  const [status, setStatus] = useState(next[0] ?? '');
  const [statusNote, setStatusNote] = useState('');
  const [pay, setPay] = useState(order.payment_status);
  const [reason, setReason] = useState('');
  const [courier, setCourier] = useState(order.courier ?? '');
  const [trackingNumber, setTrackingNumber] = useState(order.tracking_number ?? '');
  const [trackingUrl, setTrackingUrl] = useState(order.tracking_url ?? '');

  if (!canManage) return <Alert tone="info">You can view this order but your role does not allow changing it.</Alert>;

  return (
    <div className="space-y-6">
      <section className="admin-card p-4 sm:p-5">
        <h2 className="font-sans text-sm font-medium uppercase tracking-wider2">Order status</h2>
        {next.length ? (
          <div className="mt-4 space-y-3">
            <Field label="Move to"><Select value={status} onChange={(e) => setStatus(e.target.value)}>{next.map((s) => <option key={s} value={s}>{s}</option>)}</Select></Field>
            <Field label="Note (optional)"><Input value={statusNote} onChange={(e) => setStatusNote(e.target.value)} maxLength={500} /></Field>
            <button className="btn-primary btn-sm w-full" disabled={pending || !status} onClick={() => run(() => updateOrderStatus({ orderId: order.id, status, note: statusNote }), () => setStatusNote(''))}>Update status</button>
            {order.payment_method === 'cod' && status === 'delivered' && <p className="text-xs text-stone-500">Marking a cash-on-delivery order as delivered also marks the payment as paid.</p>}
          </div>
        ) : <p className="mt-3 text-sm text-stone-500">This order is {order.status}; no further status changes are possible.</p>}
        {CANCELLABLE.includes(order.status) && (
          <div className="mt-5 border-t border-stone-200 pt-4">
            <Field label="Cancellation reason"><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. customer request" maxLength={500} /></Field>
            <div className="mt-3">
              <ConfirmButton title="Cancel this order?" message="The items go back into stock and any coupon use is released. This cannot be undone." confirmLabel="Cancel order"
                className="btn-danger btn-sm w-full" action={() => cancelOrder({ orderId: order.id, reason })}>Cancel order</ConfirmButton>
            </div>
          </div>
        )}
      </section>

      <section className="admin-card p-4 sm:p-5">
        <h2 className="font-sans text-sm font-medium uppercase tracking-wider2">Payment</h2>
        <div className="mt-4 space-y-3">
          <Field label="Payment status">
            <Select value={pay} onChange={(e) => setPay(e.target.value)}>
              {['pending', 'paid', 'failed'].map((s) => <option key={s} value={s}>{s}</option>)}
              {order.payment_status === 'refunded' && <option value="refunded">refunded</option>}
            </Select>
          </Field>
          <button className="btn-outline btn-sm w-full" disabled={pending || pay === order.payment_status || pay === 'refunded'} onClick={() => run(() => updatePaymentStatus({ orderId: order.id, status: pay }))}>Save payment status</button>
        </div>
        {order.payment_status === 'paid' && (
          <div className="mt-5 border-t border-stone-200 pt-4">
            <p className="mb-3 text-xs text-stone-500">Recording a refund only updates the payment status here. Return the money to the customer yourself (cash/bank transfer or in your payment gateway dashboard).</p>
            <ConfirmButton variant="primary" className="btn-outline btn-sm w-full" title="Record refund?" confirmLabel="Record refund"
              message="Mark this payment as refunded. Make sure the money has been (or will be) returned to the customer." action={() => refundOrder({ orderId: order.id })}>Record refund</ConfirmButton>
          </div>
        )}
      </section>

      <section className="admin-card p-4 sm:p-5">
        <h2 className="font-sans text-sm font-medium uppercase tracking-wider2">Shipping &amp; tracking</h2>
        <div className="mt-4 space-y-3">
          <Field label="Courier"><Input value={courier} onChange={(e) => setCourier(e.target.value)} maxLength={80} /></Field>
          <Field label="Tracking number"><Input value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} maxLength={120} /></Field>
          <Field label="Tracking link"><Input type="url" value={trackingUrl} onChange={(e) => setTrackingUrl(e.target.value)} placeholder="https://" maxLength={500} /></Field>
          <button className="btn-outline btn-sm w-full" disabled={pending} onClick={() => run(() => updateTracking({ orderId: order.id, courier, trackingNumber, trackingUrl }))}>Save tracking</button>
        </div>
      </section>
    </div>
  );
}

export function NoteForm({ orderId, canManage }: { orderId: string; canManage: boolean }) {
  const { pending, run } = useRun();
  const [body, setBody] = useState('');
  if (!canManage) return null;
  return (
    <div className="mt-4 space-y-2">
      <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Add an internal note (not visible to the customer)" maxLength={4000} />
      <button className="btn-outline btn-sm" disabled={pending || !body.trim()} onClick={() => run(() => addOrderNote({ orderId, body }), () => setBody(''))}>Add note</button>
    </div>
  );
}
