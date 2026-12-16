'use client';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import { Field, Input, Select, Switch } from '@/components/ui/form';
import { Modal } from '@/components/ui/modal';
import { Badge } from '@/components/ui/feedback';
import { ConfirmButton } from '@/components/ui/confirm-button';
import { useToast } from '@/components/ui/toast';
import { deleteCoupon, saveCoupon, toggleCoupon } from '@/app/admin/(panel)/coupons/actions';
import { formatDate, formatPrice } from '@/lib/format';

export interface CouponRow {
  id: string; code: string; description: string | null; discount_type: 'percentage' | 'fixed'; discount_value: number; max_discount_amount: number | null;
  min_order_amount: number; usage_limit: number | null; per_customer_limit: number; used_count: number; starts_at: string | null; expires_at: string | null; is_active: boolean;
}
type Fmt = { currency: string; currency_locale: string; currency_display: 'symbol' | 'code' | 'narrowSymbol' };

/** Pakistan has no DST: datetime-local <-> ISO with +05:00 */
const toLocal = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 5 * 3600_000).toISOString().slice(0, 16) : '');
const toIso = (v: string) => (v ? `${v}:00+05:00` : '');

function status(c: CouponRow) {
  const now = Date.now();
  if (!c.is_active) return <Badge>Inactive</Badge>;
  if (c.expires_at && Date.parse(c.expires_at) < now) return <Badge tone="danger">Expired</Badge>;
  if (c.starts_at && Date.parse(c.starts_at) > now) return <Badge tone="info">Scheduled</Badge>;
  if (c.usage_limit && c.used_count >= c.usage_limit) return <Badge tone="warning">Used up</Badge>;
  return <Badge tone="success">Active</Badge>;
}

export function CouponsManager({ coupons, store }: { coupons: CouponRow[]; store: Fmt }) {
  const [editing, setEditing] = useState<CouponRow | 'new' | null>(null);
  const { toast } = useToast();
  const [pending, start] = useTransition();
  return (
    <>
      <div className="mb-4 flex justify-end"><button className="btn-primary btn-sm" onClick={() => setEditing('new')}>New coupon</button></div>
      <div className="admin-card">
        {coupons.length === 0 ? <p className="px-4 py-10 text-center text-sm text-stone-500">No coupons yet. Create your first one.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px]">
              <thead><tr className="border-b border-stone-200"><th className="admin-th">Code</th><th className="admin-th">Discount</th><th className="admin-th">Min order</th><th className="admin-th">Used</th><th className="admin-th">Valid</th><th className="admin-th">Status</th><th className="admin-th" /></tr></thead>
              <tbody>
                {coupons.map((c) => (
                  <tr key={c.id} className="border-b border-stone-100 last:border-0 hover:bg-stone-50">
                    <td className="admin-td"><span className="font-medium tracking-wide">{c.code}</span>{c.description && <div className="max-w-[200px] truncate text-xs text-stone-500">{c.description}</div>}</td>
                    <td className="admin-td">{c.discount_type === 'percentage' ? `${Number(c.discount_value)}%` : formatPrice(Number(c.discount_value), store)}{c.max_discount_amount ? <div className="text-xs text-stone-500">max {formatPrice(Number(c.max_discount_amount), store)}</div> : null}</td>
                    <td className="admin-td">{Number(c.min_order_amount) ? formatPrice(Number(c.min_order_amount), store) : '—'}</td>
                    <td className="admin-td">{c.used_count}{c.usage_limit ? ` / ${c.usage_limit}` : ''}<div className="text-xs text-stone-500">{c.per_customer_limit} per customer</div></td>
                    <td className="admin-td text-xs">{c.starts_at ? formatDate(c.starts_at) : 'Now'} → {c.expires_at ? formatDate(c.expires_at) : 'No expiry'}</td>
                    <td className="admin-td">{status(c)}</td>
                    <td className="admin-td whitespace-nowrap text-right">
                      {c.used_count > 0 && <Link href={`/admin/coupons?usage=${c.id}`} className="btn-ghost btn-sm">Usage</Link>}
                      <button className="btn-ghost btn-sm" onClick={() => setEditing(c)}>Edit</button>
                      <button className="btn-ghost btn-sm" disabled={pending} onClick={() => start(async () => { const r = await toggleCoupon({ id: c.id, is_active: !c.is_active }); toast(r.ok ? (r.message ?? 'Updated') : r.error, r.ok ? 'success' : 'error'); })}>{c.is_active ? 'Deactivate' : 'Activate'}</button>
                      {c.used_count === 0 && <ConfirmButton className="btn-ghost btn-sm text-danger" title="Delete coupon?" message={`Delete ${c.code} permanently?`} confirmLabel="Delete" action={() => deleteCoupon(c.id)}>Delete</ConfirmButton>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {editing && <CouponForm key={editing === 'new' ? 'new' : editing.id} coupon={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function CouponForm({ coupon, onClose }: { coupon: CouponRow | null; onClose: () => void }) {
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [errs, setErrs] = useState<Record<string, string[]>>({});
  const [f, setF] = useState({
    code: coupon?.code ?? '', description: coupon?.description ?? '', discount_type: coupon?.discount_type ?? 'percentage', discount_value: String(coupon?.discount_value ?? ''),
    max_discount_amount: coupon?.max_discount_amount ? String(coupon.max_discount_amount) : '', min_order_amount: String(coupon?.min_order_amount ?? 0),
    usage_limit: coupon?.usage_limit ? String(coupon.usage_limit) : '', per_customer_limit: String(coupon?.per_customer_limit ?? 1),
    starts_at: toLocal(coupon?.starts_at ?? null), expires_at: toLocal(coupon?.expires_at ?? null), is_active: coupon?.is_active ?? true,
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const submit = () => start(async () => {
    const r = await saveCoupon({ ...f, id: coupon?.id, code: f.code.trim().toUpperCase(), starts_at: toIso(f.starts_at), expires_at: toIso(f.expires_at) });
    if (r.ok) { toast('Coupon saved', 'success'); onClose(); } else { setErrs(r.fieldErrors ?? {}); toast(r.error, 'error'); }
  });
  return (
    <Modal open onClose={() => !pending && onClose()} title={coupon ? `Edit ${coupon.code}` : 'New coupon'} size="lg"
      footer={<><button className="btn-ghost btn-sm" onClick={onClose} disabled={pending}>Cancel</button><button className="btn-primary btn-sm" onClick={submit} disabled={pending}>{pending ? 'Saving…' : 'Save coupon'}</button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Code" required error={errs.code} hint="3–32 letters, numbers, - or _">
          <Input value={f.code} onChange={(e) => set('code', e.target.value.toUpperCase())} maxLength={32} placeholder="EID10" />
        </Field>
        <Field label="Description" error={errs.description}><Input value={f.description} onChange={(e) => set('description', e.target.value)} maxLength={200} /></Field>
        <Field label="Type"><Select value={f.discount_type} onChange={(e) => set('discount_type', e.target.value as 'percentage' | 'fixed')}><option value="percentage">Percentage</option><option value="fixed">Fixed amount</option></Select></Field>
        <Field label={f.discount_type === 'percentage' ? 'Percent off' : 'Amount off'} required error={errs.discount_value}><Input type="number" min={0} step="any" value={f.discount_value} onChange={(e) => set('discount_value', e.target.value)} /></Field>
        {f.discount_type === 'percentage' && <Field label="Maximum discount (optional)" error={errs.max_discount_amount}><Input type="number" min={0} step="any" value={f.max_discount_amount} onChange={(e) => set('max_discount_amount', e.target.value)} /></Field>}
        <Field label="Minimum order amount" error={errs.min_order_amount}><Input type="number" min={0} step="any" value={f.min_order_amount} onChange={(e) => set('min_order_amount', e.target.value)} /></Field>
        <Field label="Total usage limit (blank = unlimited)" error={errs.usage_limit}><Input type="number" min={1} step={1} value={f.usage_limit} onChange={(e) => set('usage_limit', e.target.value)} /></Field>
        <Field label="Uses per customer" error={errs.per_customer_limit}><Input type="number" min={1} step={1} value={f.per_customer_limit} onChange={(e) => set('per_customer_limit', e.target.value)} /></Field>
        <Field label="Starts (Pakistan time)" error={errs.starts_at}><Input type="datetime-local" value={f.starts_at} onChange={(e) => set('starts_at', e.target.value)} /></Field>
        <Field label="Expires (Pakistan time)" error={errs.expires_at}><Input type="datetime-local" value={f.expires_at} onChange={(e) => set('expires_at', e.target.value)} /></Field>
        <div className="sm:col-span-2"><Switch checked={f.is_active} onChange={(v) => set('is_active', v)} label="Active" /></div>
      </div>
    </Modal>
  );
}
