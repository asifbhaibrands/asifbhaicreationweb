'use client';
import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { Field, Input, Select } from '@/components/ui/form';
import { Modal } from '@/components/ui/modal';
import { Badge } from '@/components/ui/feedback';
import { useToast } from '@/components/ui/toast';
import { adjustStock, getVariantMovements, setLowStockThreshold, type MovementRow } from '@/app/admin/(panel)/inventory/actions';
import { formatDateTime } from '@/lib/format';

export interface InvRow { id: string; sku: string; size: string | null; color: string | null; stock: number; threshold: number; active: boolean; productId: string; productName: string; productStatus: string }

const REASONS = [['restock', 'Restock'], ['correction', 'Correction'], ['damage', 'Damage / loss'], ['return', 'Customer return'], ['manual', 'Other']] as const;
const label = (r: InvRow) => `${r.productName} — ${[r.size, r.color].filter(Boolean).join(' / ') || 'Default'}`;

export function stockBadge(stock: number, threshold: number) {
  return stock === 0 ? <Badge tone="danger">Out of stock</Badge> : stock <= threshold ? <Badge tone="warning">Low</Badge> : <Badge tone="success">In stock</Badge>;
}

export function InventoryTable({ rows, canEdit }: { rows: InvRow[]; canEdit: boolean }) {
  const [adj, setAdj] = useState<InvRow | null>(null);
  const [hist, setHist] = useState<InvRow | null>(null);
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px]">
          <thead><tr className="border-b border-stone-200"><th className="admin-th">Product / variant</th><th className="admin-th">SKU</th><th className="admin-th">Stock</th><th className="admin-th">Alert at</th><th className="admin-th">State</th><th className="admin-th" /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-stone-100 last:border-0 hover:bg-stone-50">
                <td className="admin-td"><Link href={`/admin/products/${r.productId}`} className="font-medium hover:underline">{r.productName}</Link>
                  <div className="text-xs text-stone-500">{[r.size, r.color].filter(Boolean).join(' / ') || 'Default'}{!r.active && ' · inactive'}{r.productStatus !== 'published' && ` · ${r.productStatus}`}</div></td>
                <td className="admin-td text-xs">{r.sku}</td>
                <td className="admin-td font-medium">{r.stock}</td>
                <td className="admin-td">{r.threshold}</td>
                <td className="admin-td">{stockBadge(r.stock, r.threshold)}</td>
                <td className="admin-td whitespace-nowrap text-right">
                  <button className="btn-ghost btn-sm" onClick={() => setHist(r)}>History</button>
                  <button className="btn-outline btn-sm ml-1" disabled={!canEdit} onClick={() => setAdj(r)}>Adjust</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {adj && <AdjustDialog row={adj} onClose={() => setAdj(null)} />}
      {hist && <HistoryDialog row={hist} onClose={() => setHist(null)} />}
    </>
  );
}

function AdjustDialog({ row, onClose }: { row: InvRow; onClose: () => void }) {
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [mode, setMode] = useState<'delta' | 'set'>('delta');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('restock');
  const [note, setNote] = useState('');
  const [threshold, setThreshold] = useState(String(row.threshold));
  const n = Number(value);
  const preview = value !== '' && Number.isFinite(n) ? (mode === 'delta' ? row.stock + n : n) : null;

  const save = () => start(async () => {
    const r = await adjustStock({ variantId: row.id, mode, value: n, reason, note });
    toast(r.ok ? `Stock is now ${r.data.balance}` : r.error, r.ok ? 'success' : 'error');
    if (r.ok) onClose();
  });
  const saveThreshold = () => start(async () => {
    const r = await setLowStockThreshold({ variantId: row.id, threshold });
    toast(r.ok ? 'Threshold saved' : r.error, r.ok ? 'success' : 'error');
    if (r.ok) onClose();
  });
  return (
    <Modal open onClose={onClose} title="Adjust stock" footer={<><button className="btn-ghost btn-sm" onClick={onClose}>Close</button><button className="btn-primary btn-sm" disabled={pending || value === '' || !Number.isFinite(n) || (preview !== null && preview < 0)} onClick={save}>{pending ? 'Saving…' : 'Apply adjustment'}</button></>}>
      <p className="mb-4 text-sm"><span className="font-medium">{label(row)}</span><br /><span className="text-stone-500">Current stock: {row.stock}</span></p>
      <div className="space-y-3">
        <div className="flex gap-4 text-sm" role="radiogroup" aria-label="Adjustment type">
          <label className="flex items-center gap-2"><input type="radio" checked={mode === 'delta'} onChange={() => setMode('delta')} className="accent-ink" /> Add / remove</label>
          <label className="flex items-center gap-2"><input type="radio" checked={mode === 'set'} onChange={() => setMode('set')} className="accent-ink" /> Set to exact count</label>
        </div>
        <Field label={mode === 'delta' ? 'Change (use − to remove)' : 'New stock count'} hint={preview !== null ? `Result: ${preview}${preview < 0 ? ' (not allowed)' : ''}` : undefined}>
          <Input type="number" step={1} value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <Field label="Reason"><Select value={reason} onChange={(e) => setReason(e.target.value)}>{REASONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
        <Field label="Note (optional)"><Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} /></Field>
        <div className="border-t border-stone-200 pt-4">
          <Field label="Low-stock alert threshold" hint="Shown as low when stock is at or below this number.">
            <div className="flex gap-2"><Input type="number" min={0} value={threshold} onChange={(e) => setThreshold(e.target.value)} />
              <button className="btn-outline btn-sm" disabled={pending || threshold === '' || Number(threshold) === row.threshold} onClick={saveThreshold}>Save</button></div>
          </Field>
        </div>
      </div>
    </Modal>
  );
}

function HistoryDialog({ row, onClose }: { row: InvRow; onClose: () => void }) {
  const [rows, setRows] = useState<MovementRow[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    getVariantMovements(row.id).then((r) => { if (!live) return; if (r.ok) setRows(r.data); else setErr(r.error); });
    return () => { live = false; };
  }, [row.id]);
  return (
    <Modal open onClose={onClose} title="Stock history" size="lg">
      <p className="mb-3 text-sm font-medium">{label(row)}</p>
      {err ? <p className="text-sm text-danger">{err}</p> : !rows ? <p className="text-sm text-stone-500">Loading…</p> : rows.length === 0 ? <p className="text-sm text-stone-500">No movements recorded.</p> : (
        <div className="overflow-x-auto"><table className="w-full min-w-[480px] text-sm"><thead><tr className="text-left text-[11px] uppercase tracking-wider2 text-stone-500"><th className="py-2">When</th><th>Change</th><th>Balance</th><th>Reason</th></tr></thead><tbody>
          {rows.map((m) => (
            <tr key={m.id} className="border-t border-stone-100 align-top">
              <td className="py-2 pr-3 text-xs text-stone-500">{formatDateTime(m.created_at)}</td>
              <td className={`pr-3 font-medium ${m.delta < 0 ? 'text-danger' : 'text-success'}`}>{m.delta > 0 ? `+${m.delta}` : m.delta}</td>
              <td className="pr-3">{m.balance_after}</td>
              <td className="capitalize">{m.reason.replace('_', ' ')}{m.note && <span className="block text-xs normal-case text-stone-500">{m.note}{m.by ? ` · ${m.by}` : ''}</span>}{!m.note && m.by && <span className="block text-xs text-stone-500">{m.by}</span>}</td>
            </tr>
          ))}
        </tbody></table></div>
      )}
    </Modal>
  );
}
