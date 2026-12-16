'use client';
import { useMemo, useRef, useState } from 'react';
import { SmartImage } from '@/components/ui/smart-image';
import { Modal } from '@/components/ui/modal';
import { WishlistButton } from './wishlist-button';
import { useMoney, useStore } from './providers';
import { useToast } from '@/components/ui/toast';

export interface PVImage { url: string; alt: string | null; color: string | null }
export interface PVVariant { id: string; sku: string; size: string | null; color: string | null; color_hex: string | null; price_override: number | null; stock: number; low: number }
export interface PVProduct {
  id: string; name: string; sku: string | null; base_price: number; sale_price: number | null; description: string | null; details: string | null;
  sizeGuide: string | null; images: PVImage[]; variants: PVVariant[];
  shipping: string; returns: string;
}

function Gallery({ images, name, active, setActive }: { images: PVImage[]; name: string; active: number; setActive: (i: number) => void }) {
  const [zoom, setZoom] = useState(false);
  const touch = useRef<number | null>(null);
  const go = (d: number) => images.length && setActive((active + d + images.length) % images.length);
  if (!images.length) return <div className="aspect-[3/4] bg-stone-100" role="img" aria-label={`${name} - image coming soon`} />;
  const img = images[active] ?? images[0];
  return (
    <div className="lg:grid lg:grid-cols-[72px_1fr] lg:gap-4">
      {images.length > 1 && (
        <ul className="no-scrollbar order-2 mt-3 flex gap-2 overflow-x-auto lg:order-1 lg:mt-0 lg:flex-col lg:overflow-visible">
          {images.map((im, i) => (
            <li key={im.url + i} className="shrink-0">
              <button onClick={() => setActive(i)} aria-label={`Show image ${i + 1} of ${images.length}`} aria-current={i === active}
                className={`relative block aspect-[3/4] w-16 overflow-hidden bg-stone-100 outline-offset-2 lg:w-[72px] ${i === active ? 'ring-1 ring-ink' : 'opacity-70 hover:opacity-100'}`}>
                <SmartImage src={im.url} alt="" fill sizes="72px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="relative order-1 aspect-[3/4] overflow-hidden bg-stone-100 lg:order-2"
        onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => { if (touch.current == null) return; const dx = e.changedTouches[0].clientX - touch.current; if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1); touch.current = null; }}>
        <button className="absolute inset-0 z-10 cursor-zoom-in" onClick={() => setZoom(true)} aria-label="Zoom image" />
        <SmartImage src={img.url} alt={img.alt || `${name} - image ${active + 1}`} fill priority={active === 0} sizes="(min-width:1024px) 50vw, 100vw" className="object-cover" />
        {images.length > 1 && (
          <>
            <button onClick={() => go(-1)} aria-label="Previous image" className="absolute left-2 top-1/2 z-20 hidden h-10 w-10 -translate-y-1/2 bg-paper/80 text-xl backdrop-blur hover:bg-paper sm:block">‹</button>
            <button onClick={() => go(1)} aria-label="Next image" className="absolute right-2 top-1/2 z-20 hidden h-10 w-10 -translate-y-1/2 bg-paper/80 text-xl backdrop-blur hover:bg-paper sm:block">›</button>
            <p className="absolute bottom-3 right-3 z-20 bg-paper/80 px-2 py-1 text-[11px] tracking-wider2 backdrop-blur">{active + 1} / {images.length}</p>
          </>
        )}
      </div>
      {zoom && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-paper" role="dialog" aria-modal="true" aria-label="Zoomed image">
          <button className="absolute right-4 top-4 z-10 p-2 text-3xl leading-none" onClick={() => setZoom(false)} aria-label="Close zoom">×</button>
          <div className="relative h-full w-full"><SmartImage src={img.url} alt={img.alt || name} fill sizes="100vw" className="object-contain p-4 sm:p-10" /></div>
          {images.length > 1 && <>
            <button onClick={() => go(-1)} aria-label="Previous image" className="absolute left-3 top-1/2 p-3 text-3xl">‹</button>
            <button onClick={() => go(1)} aria-label="Next image" className="absolute right-3 top-1/2 p-3 text-3xl">›</button>
          </>}
        </div>
      )}
    </div>
  );
}

export function ProductView({ p }: { p: PVProduct }) {
  const money = useMoney();
  const { addItem, items } = useStore();
  const { toast } = useToast();
  const colors = useMemo(() => { const m = new Map<string, string | null>(); p.variants.forEach((v) => v.color && !m.has(v.color) && m.set(v.color, v.color_hex)); return [...m]; }, [p.variants]);
  const sizes = useMemo(() => [...new Set(p.variants.map((v) => v.size).filter(Boolean) as string[])], [p.variants]);
  const firstInStock = p.variants.find((v) => v.stock > 0);
  const [color, setColor] = useState<string | null>(colors.length === 1 ? colors[0][0] : firstInStock?.color ?? null);
  const [size, setSize] = useState<string | null>(sizes.length === 1 ? sizes[0] : null);
  const [qty, setQty] = useState(1);
  const [guide, setGuide] = useState(false);
  const [imgIdx, setImgIdx] = useState(0);
  const [touched, setTouched] = useState(false);

  const needColor = colors.length > 0, needSize = sizes.length > 0;
  const variant = p.variants.find((v) => (!needColor || v.color === color) && (!needSize || v.size === size)) ?? null;
  const ready = (!needColor || color) && (!needSize || size);
  const sizeAvailable = (s: string) => p.variants.some((v) => v.size === s && (!needColor || !color || v.color === color) && v.stock > 0);
  const colorAvailable = (c: string) => p.variants.some((v) => v.color === c && (!needSize || !size || v.size === size) && v.stock > 0);

  const price = variant?.price_override ?? p.sale_price ?? p.base_price;
  const compare = variant?.price_override == null && p.sale_price != null ? p.base_price : null;
  const inBag = variant ? items.find((i) => i.variantId === variant.id)?.quantity ?? 0 : 0;
  const maxQty = variant ? Math.max(0, Math.min(20, variant.stock) - inBag) : 20;
  const soldOutAll = p.variants.length === 0 || p.variants.every((v) => v.stock <= 0);

  function pickColor(c: string) {
    setColor(c);
    const i = p.images.findIndex((im) => im.color && im.color.toLowerCase() === c.toLowerCase());
    if (i >= 0) setImgIdx(i);
    if (size && !p.variants.some((v) => v.color === c && v.size === size && v.stock > 0)) setSize(null);
    setQty(1);
  }
  function add() {
    setTouched(true);
    if (!ready || !variant) { toast(needSize && !size ? 'Please select a size.' : 'Please select a colour.', 'error'); return; }
    if (variant.stock <= 0 || maxQty <= 0) { toast(inBag ? 'You already have the maximum available in your bag.' : 'Sorry, this option is sold out.', 'error'); return; }
    addItem(variant.id, Math.min(qty, maxQty));
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
      <Gallery images={p.images} name={p.name} active={imgIdx} setActive={setImgIdx} />
      <div className="lg:sticky lg:top-28 lg:self-start">
        <div className="flex items-start justify-between gap-4">
          <h1 className="font-display text-3xl leading-tight sm:text-4xl">{p.name}</h1>
          <WishlistButton productId={p.id} name={p.name} className="mt-1 shrink-0" />
        </div>
        <p className="mt-3 text-lg">
          {compare && <span className="mr-2 text-stone-400 line-through">{money(compare)}</span>}
          <span>{money(price)}</span>
          {compare && <span className="ml-3 bg-ink px-2 py-0.5 align-middle text-[10px] uppercase tracking-wider2 text-paper">Sale</span>}
        </p>
        {(variant?.sku || p.sku) && <p className="mt-1 text-xs text-stone-500">SKU: {variant?.sku ?? p.sku}</p>}

        {colors.length > 0 && (
          <fieldset className="mt-8">
            <legend className="eyebrow mb-3 !text-ink">Colour{color ? `: ${color}` : ''}</legend>
            <div className="flex flex-wrap gap-2">
              {colors.map(([name, hex]) => (
                <button key={name} type="button" onClick={() => pickColor(name)} aria-pressed={color === name} disabled={!colorAvailable(name) && !(color === name)}
                  className={`flex items-center gap-2 border px-3.5 py-2.5 text-xs transition disabled:cursor-not-allowed disabled:text-stone-300 disabled:line-through ${color === name ? 'border-ink' : 'border-stone-300 hover:border-ink'}`}>
                  {hex && <span className="h-4 w-4 rounded-full border border-stone-300" style={{ background: hex }} aria-hidden />}{name}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {sizes.length > 0 && (
          <fieldset className="mt-6">
            <div className="mb-3 flex items-center justify-between">
              <legend className="eyebrow !text-ink">Size{size ? `: ${size}` : ''}</legend>
              {p.sizeGuide && <button type="button" onClick={() => setGuide(true)} className="text-[11px] uppercase tracking-wider2 underline">Size guide</button>}
            </div>
            <div className="flex flex-wrap gap-2">
              {sizes.map((s) => {
                const ok = sizeAvailable(s);
                return (
                  <button key={s} type="button" disabled={!ok} aria-pressed={size === s} onClick={() => { setSize(s); setQty(1); }}
                    className={`min-w-12 border px-4 py-2.5 text-xs transition disabled:cursor-not-allowed disabled:border-stone-200 disabled:text-stone-300 disabled:line-through ${size === s ? 'border-ink bg-ink text-paper' : 'border-stone-300 hover:border-ink'}`}>{s}</button>
                );
              })}
            </div>
            {touched && needSize && !size && <p className="field-error">Please select a size.</p>}
          </fieldset>
        )}

        <div className="mt-6 min-h-5 text-sm" aria-live="polite">
          {soldOutAll ? <p className="text-danger">Sold out</p>
            : variant && variant.stock <= 0 ? <p className="text-danger">This option is sold out</p>
            : variant && variant.stock <= variant.low ? <p className="text-amber-700">Only {variant.stock} left in stock</p>
            : variant ? <p className="text-success">In stock</p> : null}
        </div>

        <div className="mt-4 flex items-stretch gap-3">
          <div className="inline-flex items-center border border-stone-300">
            <button type="button" className="h-12 w-11 hover:bg-stone-100 disabled:opacity-30" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="Decrease quantity">−</button>
            <span className="w-9 text-center text-sm" aria-live="polite" aria-label={`Quantity ${qty}`}>{qty}</span>
            <button type="button" className="h-12 w-11 hover:bg-stone-100 disabled:opacity-30" onClick={() => setQty((q) => Math.min(maxQty || 1, q + 1))} disabled={qty >= maxQty} aria-label="Increase quantity">+</button>
          </div>
          <button type="button" onClick={add} disabled={soldOutAll || (!!variant && variant.stock <= 0)} className="btn-primary flex-1 !py-3.5">
            {soldOutAll || (variant && variant.stock <= 0) ? 'Sold out' : 'Add to bag'}
          </button>
        </div>
        {inBag > 0 && <p className="mt-2 text-xs text-stone-500">{inBag} of this option already in your bag.</p>}

        <div className="mt-10 divide-y divide-stone-200 border-y border-stone-200 text-sm">
          {p.description && <details open className="group py-4"><summary className="cursor-pointer list-none text-[12px] uppercase tracking-wider2">Description</summary><p className="mt-3 whitespace-pre-line text-stone-600">{p.description}</p></details>}
          {p.details && <details className="py-4"><summary className="cursor-pointer list-none text-[12px] uppercase tracking-wider2">Fabric & care</summary><p className="mt-3 whitespace-pre-line text-stone-600">{p.details}</p></details>}
          <details className="py-4"><summary className="cursor-pointer list-none text-[12px] uppercase tracking-wider2">Shipping information</summary>
            <p className="mt-3 whitespace-pre-line text-stone-600">{p.shipping || 'Shipping details are shown at checkout.'}</p></details>
          <details className="py-4"><summary className="cursor-pointer list-none text-[12px] uppercase tracking-wider2">Returns & exchanges</summary>
            <p className="mt-3 whitespace-pre-line text-stone-600">{p.returns || 'Please contact us for our returns and exchange options.'}</p></details>
        </div>
      </div>
      <Modal open={guide} onClose={() => setGuide(false)} title="Size guide" size="lg"><p className="whitespace-pre-line text-sm text-stone-700">{p.sizeGuide}</p></Modal>
    </div>
  );
}
