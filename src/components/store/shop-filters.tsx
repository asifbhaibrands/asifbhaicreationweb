'use client';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useState, useTransition } from 'react';
import { SORT_LABELS, type Sort } from '@/lib/data/catalog-shared';

interface Facets { sizes: string[]; colors: { name: string; hex: string | null }[]; minPrice: number; maxPrice: number }

/** URL-driven filters (shareable + crawl-safe). Sizes/colours toggle; price applies on submit; sort is immediate. */
export function ShopFilters({ facets, total, currency }: { facets: Facets; total: number; currency: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const sizes = sp.get('size')?.split(',').filter(Boolean) ?? [];
  const colors = sp.get('color')?.split(',').filter(Boolean) ?? [];
  const sort = (sp.get('sort') as Sort) || 'newest';
  const [min, setMin] = useState(sp.get('min') ?? '');
  const [max, setMax] = useState(sp.get('max') ?? '');

  function push(mut: (p: URLSearchParams) => void) {
    const p = new URLSearchParams(sp.toString());
    mut(p);
    p.delete('page');
    const qs = p.toString();
    start(() => router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }
  const toggle = (key: 'size' | 'color', value: string) => push((p) => {
    const cur = p.get(key)?.split(',').filter(Boolean) ?? [];
    const next = cur.includes(value) ? cur.filter((x) => x !== value) : [...cur, value];
    next.length ? p.set(key, next.join(',')) : p.delete(key);
  });
  const active = sizes.length + colors.length + (sp.get('min') ? 1 : 0) + (sp.get('max') ? 1 : 0);
  const clear = () => start(() => { setMin(''); setMax(''); const q = sp.get('q'); router.push(q ? `${pathname}?q=${encodeURIComponent(q)}` : pathname, { scroll: false }); });

  const panel = (
    <div className="space-y-8">
      {facets.sizes.length > 0 && (
        <fieldset>
          <legend className="eyebrow mb-3 !text-ink">Size</legend>
          <div className="flex flex-wrap gap-2">
            {facets.sizes.map((s) => (
              <button key={s} type="button" aria-pressed={sizes.includes(s)} onClick={() => toggle('size', s)}
                className={`min-w-11 border px-3 py-2 text-xs transition ${sizes.includes(s) ? 'border-ink bg-ink text-paper' : 'border-stone-300 hover:border-ink'}`}>{s}</button>
            ))}
          </div>
        </fieldset>
      )}
      {facets.colors.length > 0 && (
        <fieldset>
          <legend className="eyebrow mb-3 !text-ink">Colour</legend>
          <div className="flex flex-wrap gap-2">
            {facets.colors.map((c) => (
              <button key={c.name} type="button" aria-pressed={colors.includes(c.name)} onClick={() => toggle('color', c.name)}
                className={`flex items-center gap-2 border px-3 py-2 text-xs transition ${colors.includes(c.name) ? 'border-ink bg-ink text-paper' : 'border-stone-300 hover:border-ink'}`}>
                {c.hex && <span className="h-3 w-3 rounded-full border border-stone-300" style={{ background: c.hex }} aria-hidden />}{c.name}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset>
        <legend className="eyebrow mb-3 !text-ink">Price ({currency})</legend>
        <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); push((p) => { min ? p.set('min', min) : p.delete('min'); max ? p.set('max', max) : p.delete('max'); }); }}>
          <label className="sr-only" htmlFor="pmin">Minimum price</label>
          <input id="pmin" inputMode="numeric" pattern="\d*" className="field-input !py-2" placeholder={String(facets.minPrice || 0)} value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ''))} />
          <span aria-hidden>–</span>
          <label className="sr-only" htmlFor="pmax">Maximum price</label>
          <input id="pmax" inputMode="numeric" pattern="\d*" className="field-input !py-2" placeholder={String(facets.maxPrice || '')} value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ''))} />
          <button className="btn-outline btn-sm">Go</button>
        </form>
      </fieldset>
      {active > 0 && <button className="text-xs uppercase tracking-wider2 underline" onClick={clear}>Clear all filters ({active})</button>}
    </div>
  );

  return (
    <div aria-busy={pending}>
      <div className="flex items-center justify-between gap-4 border-y border-stone-200 py-3">
        <button className="text-[12px] uppercase tracking-wider2 lg:hidden" onClick={() => setOpen(true)}>Filters{active ? ` (${active})` : ''}</button>
        <p className="hidden text-xs text-stone-500 lg:block">{total} {total === 1 ? 'item' : 'items'}</p>
        <div className="flex items-center gap-2">
          <label htmlFor="sort" className="text-[11px] uppercase tracking-wider2 text-stone-500">Sort</label>
          <select id="sort" value={sort} onChange={(e) => push((p) => (e.target.value === 'newest' ? p.delete('sort') : p.set('sort', e.target.value)))} className="border-0 bg-transparent py-1 pr-6 text-xs uppercase tracking-wider2 outline-none">
            {(Object.keys(SORT_LABELS) as Sort[]).map((k) => <option key={k} value={k}>{SORT_LABELS[k]}</option>)}
          </select>
        </div>
      </div>
      <aside className="hidden lg:block lg:pr-6" aria-label="Filters"><div className="sticky top-28 pt-6">{panel}</div></aside>
      {open && (
        <div className="fixed inset-0 z-[70] lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 flex max-h-[85vh] flex-col bg-paper">
            <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4"><span className="eyebrow !text-ink">Filters</span><button onClick={() => setOpen(false)} aria-label="Close filters" className="text-2xl leading-none">×</button></div>
            <div className="overflow-y-auto px-5 py-6">{panel}</div>
            <div className="safe-bottom border-t border-stone-200 p-4"><button className="btn-primary w-full" onClick={() => setOpen(false)}>Show {total} items</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
