'use client';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { SmartImage } from '@/components/ui/smart-image';
import { Badge } from '@/components/ui/feedback';
import { ConfirmButton } from '@/components/ui/confirm-button';
import { useToast } from '@/components/ui/toast';
import { formatPrice } from '@/lib/format';
import type { BusinessSettings } from '@/lib/types';
import { bulkSetProductStatusAction, deleteProductAction, setProductStatusAction } from '@/app/admin/(panel)/products/actions';

export interface ProductRow {
  id: string; name: string; status: 'draft' | 'published' | 'archived'; base_price: number; sale_price: number | null;
  image: string | null; alt: string; category: string | null; stock: number; variantCount: number; lowStock: boolean; flags: string[];
}

const tone = { published: 'success', draft: 'warning', archived: 'neutral' } as const;

export function ProductsTable({ rows, store }: { rows: ProductRow[]; store: BusinessSettings['store'] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const allSelected = sel.size === rows.length;

  const bulk = (status: 'draft' | 'published') => start(async () => {
    const r = await bulkSetProductStatusAction([...sel], status);
    if (r.ok) { toast(`${r.data.updated} updated${r.data.skipped ? `, ${r.data.skipped} skipped (no active variants)` : ''}`); setSel(new Set()); router.refresh(); }
    else toast(r.error, 'error');
  });
  const setStatus = (id: string, status: 'draft' | 'published' | 'archived') => start(async () => {
    const r = await setProductStatusAction(id, status);
    toast(r.ok ? (r.message ?? 'Saved') : r.error, r.ok ? 'success' : 'error');
    if (r.ok) router.refresh();
  });

  return (
    <div>
      {sel.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-stone-200 bg-stone-50 px-4 py-2.5 text-sm">
          <span>{sel.size} selected</span>
          <button className="btn-outline btn-sm" disabled={pending} onClick={() => bulk('published')}>Publish</button>
          <button className="btn-outline btn-sm" disabled={pending} onClick={() => bulk('draft')}>Unpublish</button>
        </div>
      )}
      {/* desktop table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[760px]">
          <thead className="border-b border-stone-200 bg-stone-50">
            <tr>
              <th className="admin-th w-10"><input type="checkbox" aria-label="Select all" checked={allSelected} onChange={() => setSel(allSelected ? new Set() : new Set(rows.map((r) => r.id)))} /></th>
              <th className="admin-th">Product</th><th className="admin-th">Status</th><th className="admin-th">Price</th><th className="admin-th">Stock</th><th className="admin-th text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-stone-50/60">
                <td className="admin-td"><input type="checkbox" aria-label={`Select ${r.name}`} checked={sel.has(r.id)} onChange={() => toggle(r.id)} /></td>
                <td className="admin-td">
                  <Link href={`/admin/products/${r.id}`} className="flex items-center gap-3">
                    <span className="relative h-14 w-11 shrink-0 overflow-hidden bg-stone-100"><SmartImage src={r.image} alt={r.alt} fill sizes="44px" className="object-cover" /></span>
                    <span><span className="block font-medium">{r.name}</span><span className="text-xs text-stone-500">{r.category ?? 'Uncategorised'}{r.flags.length ? ` · ${r.flags.join(', ')}` : ''}</span></span>
                  </Link>
                </td>
                <td className="admin-td"><Badge tone={tone[r.status]}>{r.status}</Badge></td>
                <td className="admin-td">{r.sale_price != null ? <><span className="font-medium">{formatPrice(r.sale_price, store)}</span> <s className="text-xs text-stone-400">{formatPrice(r.base_price, store)}</s></> : formatPrice(r.base_price, store)}</td>
                <td className="admin-td">{r.variantCount === 0 ? <Badge tone="warning">No variants</Badge> : <span className={r.stock === 0 ? 'text-danger' : r.lowStock ? 'text-amber-700' : ''}>{r.stock} <span className="text-xs text-stone-500">/ {r.variantCount} var.</span></span>}</td>
                <td className="admin-td"><RowActions r={r} pending={pending} setStatus={setStatus} onDeleted={() => router.refresh()} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* mobile cards */}
      <ul className="divide-y divide-stone-100 md:hidden">
        {rows.map((r) => (
          <li key={r.id} className="flex gap-3 p-4">
            <input type="checkbox" className="mt-1" aria-label={`Select ${r.name}`} checked={sel.has(r.id)} onChange={() => toggle(r.id)} />
            <Link href={`/admin/products/${r.id}`} className="relative h-20 w-16 shrink-0 overflow-hidden bg-stone-100"><SmartImage src={r.image} alt={r.alt} fill sizes="64px" className="object-cover" /></Link>
            <div className="min-w-0 flex-1">
              <Link href={`/admin/products/${r.id}`} className="block truncate font-medium">{r.name}</Link>
              <p className="text-xs text-stone-500">{r.category ?? 'Uncategorised'} · {r.variantCount ? `${r.stock} in stock` : 'No variants'}</p>
              <div className="mt-1 flex items-center gap-2"><Badge tone={tone[r.status]}>{r.status}</Badge><span className="text-sm">{formatPrice(r.sale_price ?? r.base_price, store)}</span></div>
              <div className="mt-2"><RowActions r={r} pending={pending} setStatus={setStatus} onDeleted={() => router.refresh()} /></div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RowActions({ r, pending, setStatus, onDeleted }: { r: ProductRow; pending: boolean; setStatus: (id: string, s: 'draft' | 'published' | 'archived') => void; onDeleted: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      <Link href={`/admin/products/${r.id}`} className="btn-outline btn-sm">Edit</Link>
      {r.status === 'published'
        ? <button className="btn-ghost btn-sm" disabled={pending} onClick={() => setStatus(r.id, 'draft')}>Unpublish</button>
        : <button className="btn-ghost btn-sm" disabled={pending} onClick={() => setStatus(r.id, 'published')}>Publish</button>}
      <ConfirmButton
        title="Delete product" confirmLabel="Delete" className="btn-ghost btn-sm text-danger"
        message={`Delete “${r.name}” permanently, including its images and variants? Past orders keep their details. If you only want to hide it, archive or unpublish instead.`}
        action={() => deleteProductAction(r.id)} onDone={(res) => res.ok && onDeleted()}
      >Delete</ConfirmButton>
    </div>
  );
}
