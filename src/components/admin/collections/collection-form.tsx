'use client';
import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Field, Input, Textarea, Checkbox } from '@/components/ui/form';
import { ImageUploader, type UploadedImage } from '@/components/admin/image-uploader';
import { ConfirmButton } from '@/components/ui/confirm-button';
import { Alert } from '@/components/ui/feedback';
import { useToast } from '@/components/ui/toast';
import { slugify } from '@/lib/format';
import { saveCollectionAction, deleteCollectionAction } from '@/app/admin/(panel)/categories/actions';

export interface CollectionFormData {
  id?: string; name: string; slug: string; description: string; banner: UploadedImage[]; seo_title: string; seo_description: string;
  keywords: string; sort_order: number; is_featured: boolean; is_visible: boolean; product_ids: string[];
}
const EMPTY: CollectionFormData = { name: '', slug: '', description: '', banner: [], seo_title: '', seo_description: '', keywords: '', sort_order: 0, is_featured: false, is_visible: true, product_ids: [] };

export function CollectionForm({ initial, products }: { initial: CollectionFormData | null; products: { id: string; name: string; status: string }[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [f, setF] = useState<CollectionFormData>(initial ?? EMPTY);
  const [touched, setTouched] = useState(!!initial);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [q, setQ] = useState('');
  const [pending, start] = useTransition();
  const set = <K extends keyof CollectionFormData>(k: K, v: CollectionFormData[K]) => setF((s) => ({ ...s, [k]: v }));
  const selected = useMemo(() => new Set(f.product_ids), [f.product_ids]);
  const shown = useMemo(() => products.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 80), [products, q]);
  const toggle = (id: string) => set('product_ids', selected.has(id) ? f.product_ids.filter((x) => x !== id) : [...f.product_ids, id]);

  function submit() {
    start(async () => {
      setErrors({});
      const r = await saveCollectionAction({
        id: f.id, name: f.name, slug: f.slug, description: f.description,
        banner: f.banner[0] ? { url: f.banner[0].url, public_id: f.banner[0].public_id, alt_text: f.banner[0].alt_text ?? null } : null,
        seo_title: f.seo_title, seo_description: f.seo_description, keywords: f.keywords.split(',').map((k) => k.trim()).filter(Boolean),
        sort_order: Number(f.sort_order) || 0, is_featured: f.is_featured, is_visible: f.is_visible, product_ids: f.product_ids,
      });
      if (!r.ok) { setErrors(r.fieldErrors ?? {}); toast(r.error, 'error'); return; }
      toast(r.message ?? 'Saved');
      router.replace('/admin/collections');
      router.refresh();
    });
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="admin-card mb-6 space-y-4 p-4 sm:p-6">
      <h2 className="font-sans text-sm font-medium uppercase tracking-wider2">{initial ? 'Edit collection' : 'New collection'}</h2>
      {Object.keys(errors).length > 0 && <Alert tone="danger">Please fix the highlighted fields.</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="k-name" required error={errors.name}>
          <Input id="k-name" value={f.name} maxLength={120} onChange={(e) => { set('name', e.target.value); if (!touched) set('slug', slugify(e.target.value)); }} />
        </Field>
        <Field label="URL slug" htmlFor="k-slug" required error={errors.slug} hint={`/collections/${f.slug || 'collection'}`}>
          <Input id="k-slug" value={f.slug} onChange={(e) => { setTouched(true); set('slug', slugify(e.target.value)); }} />
        </Field>
      </div>
      <Field label="Description" htmlFor="k-desc" error={errors.description}><Textarea id="k-desc" rows={3} value={f.description} onChange={(e) => set('description', e.target.value)} /></Field>
      <ImageUploader folder="collections" label="Collection banner" value={f.banner} onChange={(v) => set('banner', v)} aspect="aspect-[16/9]" />

      <div>
        <span className="field-label">Products in this collection ({f.product_ids.length})</span>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products…" aria-label="Search products" />
        <ul className="mt-2 max-h-64 divide-y divide-stone-100 overflow-y-auto border border-stone-200">
          {shown.length === 0 && <li className="p-3 text-sm text-stone-500">{products.length ? 'No products match.' : 'No products yet.'}</li>}
          {shown.map((p) => (
            <li key={p.id} className="px-3 py-2"><Checkbox label={<>{p.name} {p.status !== 'published' && <span className="text-xs text-stone-500">({p.status})</span>}</>} checked={selected.has(p.id)} onChange={() => toggle(p.id)} /></li>
          ))}
        </ul>
        {errors.product_ids && <p className="field-error">{errors.product_ids[0]}</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="SEO title" htmlFor="k-st" hint={`${f.seo_title.length}/70`} error={errors.seo_title}><Input id="k-st" maxLength={70} value={f.seo_title} onChange={(e) => set('seo_title', e.target.value)} /></Field>
        <Field label="Keywords (comma separated)" htmlFor="k-kw"><Input id="k-kw" value={f.keywords} onChange={(e) => set('keywords', e.target.value)} /></Field>
        <Field label="Sort order" htmlFor="k-sort" hint="Lower numbers first"><Input id="k-sort" type="number" value={f.sort_order} onChange={(e) => set('sort_order', Number(e.target.value))} /></Field>
      </div>
      <Field label="Meta description" htmlFor="k-sd" hint={`${f.seo_description.length}/200`} error={errors.seo_description}><Textarea id="k-sd" rows={2} maxLength={200} value={f.seo_description} onChange={(e) => set('seo_description', e.target.value)} /></Field>
      <div className="flex flex-wrap gap-6">
        <Checkbox label="Visible in the shop" checked={f.is_visible} onChange={(e) => set('is_visible', e.target.checked)} />
        <Checkbox label="Featured on the homepage" checked={f.is_featured} onChange={(e) => set('is_featured', e.target.checked)} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>{initial?.id && (
          <ConfirmButton title="Delete collection" confirmLabel="Delete" message={`Delete “${f.name}”? The products themselves are not deleted.`}
            action={() => deleteCollectionAction(initial.id!)} onDone={(r) => { if (r.ok) { router.replace('/admin/collections'); router.refresh(); } }}>Delete</ConfirmButton>
        )}</div>
        <div className="flex gap-2">
          <button type="button" className="btn-ghost btn-sm" disabled={pending} onClick={() => router.replace('/admin/collections')}>Cancel</button>
          <button className="btn-primary btn-sm" disabled={pending}>{pending ? 'Saving…' : 'Save collection'}</button>
        </div>
      </div>
    </form>
  );
}
