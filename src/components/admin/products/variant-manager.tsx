'use client';
import { useState } from 'react';
import { Field, Input, Checkbox } from '@/components/ui/form';
import { useToast } from '@/components/ui/toast';

export interface VariantForm {
  id?: string; sku: string; size: string; color: string; color_hex: string; price_override: string;
  stock_quantity: number | string; original_stock?: number; low_stock_threshold: number | string; is_active: boolean;
}

const clean = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 8);

export function VariantManager({ variants, onChange, baseSku, error }: { variants: VariantForm[]; onChange: (v: VariantForm[]) => void; baseSku: string; error?: string[] }) {
  const { toast } = useToast();
  const [sizes, setSizes] = useState('');
  const [colors, setColors] = useState('');
  const [stock, setStock] = useState('0');

  const update = (i: number, patch: Partial<VariantForm>) => onChange(variants.map((v, k) => (k === i ? { ...v, ...patch } : v)));
  const makeSku = (size: string, color: string) => [baseSku || 'SKU', clean(size), clean(color)].filter(Boolean).join('-');

  function generate() {
    const S = sizes.split(',').map((x) => x.trim()).filter(Boolean);
    // colours may be "Ivory" or "Ivory:#f5f0e6"
    const C = colors.split(',').map((x) => x.trim()).filter(Boolean).map((x) => { const [name, hex] = x.split(':').map((p) => p.trim()); return { name, hex: /^#[0-9a-fA-F]{6}$/.test(hex ?? '') ? hex : '' }; });
    if (!S.length && !C.length) { toast('Enter sizes and/or colours first (comma separated).', 'error'); return; }
    const sl = S.length ? S : [''];
    const cl = C.length ? C : [{ name: '', hex: '' }];
    const have = new Set(variants.map((v) => `${v.size.toLowerCase()}|${v.color.toLowerCase()}`));
    const add: VariantForm[] = [];
    for (const s of sl) for (const c of cl) {
      if (have.has(`${s.toLowerCase()}|${c.name.toLowerCase()}`)) continue;
      add.push({ sku: makeSku(s, c.name), size: s, color: c.name, color_hex: c.hex, price_override: '', stock_quantity: Math.max(0, Number(stock) || 0), low_stock_threshold: 3, is_active: true });
    }
    if (!add.length) { toast('Those combinations already exist.', 'info'); return; }
    onChange([...variants, ...add]);
    toast(`${add.length} variant${add.length === 1 ? '' : 's'} added — review SKUs and stock, then save.`);
  }

  const total = variants.reduce((n, v) => n + (Number(v.stock_quantity) || 0), 0);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-sans text-sm font-medium uppercase tracking-wider2">Variants & stock</h2>
          <p className="mt-1 text-xs text-stone-500">Each size/colour combination is a variant with its own SKU and stock. {variants.length} variants · {total} units.</p>
        </div>
        <button type="button" className="btn-outline btn-sm" onClick={() => onChange([...variants, { sku: makeSku('', ''), size: '', color: '', color_hex: '', price_override: '', stock_quantity: 0, low_stock_threshold: 3, is_active: true }])}>Add single variant</button>
      </div>

      <div className="mt-4 grid gap-3 rounded border border-dashed border-stone-300 bg-stone-50 p-3 sm:grid-cols-[1fr_1fr_110px_auto] sm:items-end">
        <Field label="Sizes" hint="e.g. S, M, L, XL"><Input value={sizes} onChange={(e) => setSizes(e.target.value)} placeholder="S, M, L" /></Field>
        <Field label="Colours" hint="Name or Name:#hex, e.g. Ivory:#f5f0e6"><Input value={colors} onChange={(e) => setColors(e.target.value)} placeholder="Ivory:#f5f0e6, Black:#000000" /></Field>
        <Field label="Stock each"><Input inputMode="numeric" value={stock} onChange={(e) => setStock(e.target.value)} /></Field>
        <button type="button" className="btn-primary btn-sm" onClick={generate}>Generate</button>
      </div>

      {error && <p className="field-error" role="alert">{error[0]}</p>}

      {variants.length === 0 ? (
        <p className="mt-4 text-sm text-stone-500">No variants yet. A product needs at least one active variant to be published and purchased.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {variants.map((v, i) => (
            <li key={v.id ?? `new-${i}`} className="rounded border border-stone-200 p-3">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
                <Field label="Size" className="min-w-0"><Input value={v.size} onChange={(e) => update(i, { size: e.target.value })} /></Field>
                <Field label="Colour" className="min-w-0"><Input value={v.color} onChange={(e) => update(i, { color: e.target.value })} /></Field>
                <Field label="Hex" className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <input type="color" aria-label="Colour picker" className="h-[46px] w-10 shrink-0 cursor-pointer border border-stone-300 bg-paper p-0.5" value={/^#[0-9a-fA-F]{6}$/.test(v.color_hex) ? v.color_hex : '#ffffff'} onChange={(e) => update(i, { color_hex: e.target.value })} />
                    <Input value={v.color_hex} placeholder="#RRGGBB" onChange={(e) => update(i, { color_hex: e.target.value })} />
                  </div>
                </Field>
                <Field label="SKU" className="min-w-0"><Input value={v.sku} onChange={(e) => update(i, { sku: e.target.value })} /></Field>
                <Field label="Price override" className="min-w-0"><Input inputMode="decimal" value={v.price_override} placeholder="Optional" onChange={(e) => update(i, { price_override: e.target.value })} /></Field>
                <Field label={v.id ? `Stock (was ${v.original_stock ?? 0})` : 'Stock'} className="min-w-0"><Input inputMode="numeric" value={String(v.stock_quantity)} onChange={(e) => update(i, { stock_quantity: e.target.value === '' ? '' : Number(e.target.value.replace(/\D/g, '')) })} /></Field>
                <Field label="Low-stock at" className="min-w-0"><Input inputMode="numeric" value={String(v.low_stock_threshold)} onChange={(e) => update(i, { low_stock_threshold: e.target.value === '' ? '' : Number(e.target.value.replace(/\D/g, '')) })} /></Field>
                <div className="flex items-end justify-between gap-2 pb-2.5">
                  <Checkbox label="Active" checked={v.is_active} onChange={(e) => update(i, { is_active: e.target.checked })} />
                  <button type="button" className="text-xs text-danger underline" onClick={() => onChange(variants.filter((_, k) => k !== i))}>Remove</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="field-hint mt-3">Stock changes are recorded in the inventory history. Removing a saved variant deletes it (existing orders keep their copy).</p>
    </div>
  );
}
