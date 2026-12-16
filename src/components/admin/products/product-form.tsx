'use client';
import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Field, Input, Select, Textarea, Checkbox } from '@/components/ui/form';
import { ImageUploader, type UploadedImage } from '@/components/admin/image-uploader';
import { ConfirmButton } from '@/components/ui/confirm-button';
import { Alert } from '@/components/ui/feedback';
import { useToast } from '@/components/ui/toast';
import { slugify } from '@/lib/format';
import { saveProductAction, deleteProductAction } from '@/app/admin/(panel)/products/actions';
import { VariantManager, type VariantForm } from './variant-manager';

export interface ProductFormData {
  id?: string; name: string; slug: string; description: string; details: string; category_id: string | null; collection_ids: string[];
  base_price: string; sale_price: string; sku: string; status: 'draft' | 'published' | 'archived';
  is_new_arrival: boolean; is_best_seller: boolean; is_featured: boolean; size_guide: string;
  seo_title: string; seo_description: string; keywords: string[]; images: UploadedImage[]; variants: VariantForm[];
}

const EMPTY: ProductFormData = {
  name: '', slug: '', description: '', details: '', category_id: null, collection_ids: [], base_price: '', sale_price: '', sku: '', status: 'draft',
  is_new_arrival: false, is_best_seller: false, is_featured: false, size_guide: '', seo_title: '', seo_description: '', keywords: [], images: [], variants: [],
};

export function ProductForm({ initial, options, orderCount }: { initial: ProductFormData | null; options: { categories: { id: string; name: string }[]; collections: { id: string; name: string }[] }; orderCount: number }) {
  const router = useRouter();
  const { toast } = useToast();
  const [f, setF] = useState<ProductFormData>(initial ?? EMPTY);
  const [slugTouched, setSlugTouched] = useState(!!initial);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [pending, start] = useTransition();
  const [kw, setKw] = useState((initial?.keywords ?? []).join(', '));
  const set = <K extends keyof ProductFormData>(k: K, v: ProductFormData[K]) => setF((s) => ({ ...s, [k]: v }));
  const err = (k: string) => errors[k];
  const baseSku = useMemo(() => f.sku || f.slug.toUpperCase().replace(/-/g, '').slice(0, 10), [f.sku, f.slug]);

  function submit(status?: ProductFormData['status']) {
    const payload = { ...f, status: status ?? f.status, keywords: kw.split(',').map((k) => k.trim()).filter(Boolean) };
    start(async () => {
      setErrors({});
      const r = await saveProductAction({ ...payload, images: payload.images.map((i) => ({ url: i.url, public_id: i.public_id, alt_text: i.alt_text ?? null, color: i.color ?? null })) });
      if (!r.ok) { setErrors(r.fieldErrors ?? {}); toast(r.error, 'error'); return; }
      toast(r.message ?? 'Saved');
      if (!initial) router.replace(`/admin/products/${r.data.id}`);
      else { set('status', payload.status); router.refresh(); }
    });
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="space-y-6 pb-24">
      {Object.keys(errors).length > 0 && <Alert tone="danger">Please fix the highlighted fields: {Object.entries(errors).map(([k, v]) => `${k.replace(/_/g, ' ')} — ${v[0]}`).join(' · ')}</Alert>}

      <section className="admin-card space-y-4 p-4 sm:p-6">
        <h2 className="font-sans text-sm font-medium uppercase tracking-wider2">Details</h2>
        <Field label="Product name" htmlFor="name" required error={err('name')}>
          <Input id="name" value={f.name} maxLength={160} onChange={(e) => { set('name', e.target.value); if (!slugTouched) set('slug', slugify(e.target.value)); }} />
        </Field>
        <Field label="URL slug" htmlFor="slug" required error={err('slug')} hint={`/product/${f.slug || 'your-product'}`}>
          <Input id="slug" value={f.slug} onChange={(e) => { setSlugTouched(true); set('slug', slugify(e.target.value)); }} />
        </Field>
        <Field label="Description" htmlFor="description" error={err('description')}><Textarea id="description" rows={5} value={f.description} onChange={(e) => set('description', e.target.value)} /></Field>
        <Field label="Fabric, care & fit notes" htmlFor="details" error={err('details')}><Textarea id="details" rows={4} value={f.details} onChange={(e) => set('details', e.target.value)} /></Field>
      </section>

      <section className="admin-card space-y-4 p-4 sm:p-6">
        <h2 className="font-sans text-sm font-medium uppercase tracking-wider2">Pricing</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Regular price" htmlFor="base_price" required error={err('base_price')}><Input id="base_price" inputMode="decimal" value={f.base_price} onChange={(e) => set('base_price', e.target.value)} /></Field>
          <Field label="Sale price" htmlFor="sale_price" error={err('sale_price')} hint="Leave empty for no discount"><Input id="sale_price" inputMode="decimal" value={f.sale_price} onChange={(e) => set('sale_price', e.target.value)} /></Field>
          <Field label="Product SKU" htmlFor="sku" error={err('sku')}><Input id="sku" value={f.sku} onChange={(e) => set('sku', e.target.value)} /></Field>
        </div>
      </section>

      <section className="admin-card p-4 sm:p-6">
        <ImageUploader folder="products" multiple max={12} label="Product images (first image is the cover)" value={f.images} onChange={(v) => set('images', v)} />
        <p className="field-hint mt-3">JPG, PNG, WebP or AVIF up to 10 MB. Add descriptive alt text for accessibility and SEO. Removed images are deleted from Cloudinary when you save.</p>
      </section>

      <section className="admin-card p-4 sm:p-6">
        <VariantManager variants={f.variants} onChange={(v) => set('variants', v)} baseSku={baseSku} error={err('variants')} />
      </section>

      <section className="admin-card space-y-4 p-4 sm:p-6">
        <h2 className="font-sans text-sm font-medium uppercase tracking-wider2">Organisation</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category" htmlFor="category" error={err('category_id')}>
            <Select id="category" value={f.category_id ?? ''} onChange={(e) => set('category_id', e.target.value || null)}>
              <option value="">Uncategorised</option>
              {options.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Status" htmlFor="status" error={err('status')}>
            <Select id="status" value={f.status} onChange={(e) => set('status', e.target.value as ProductFormData['status'])}>
              <option value="draft">Draft (hidden)</option><option value="published">Published</option><option value="archived">Archived (hidden)</option>
            </Select>
          </Field>
        </div>
        <div>
          <span className="field-label">Collections</span>
          {options.collections.length === 0 ? <p className="text-sm text-stone-500">No collections yet.</p> : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {options.collections.map((c) => (
                <Checkbox key={c.id} label={c.name} checked={f.collection_ids.includes(c.id)}
                  onChange={(e) => set('collection_ids', e.target.checked ? [...f.collection_ids, c.id] : f.collection_ids.filter((x) => x !== c.id))} />
              ))}
            </div>
          )}
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <Checkbox label="New arrival" checked={f.is_new_arrival} onChange={(e) => set('is_new_arrival', e.target.checked)} />
          <Checkbox label="Best seller" checked={f.is_best_seller} onChange={(e) => set('is_best_seller', e.target.checked)} />
          <Checkbox label="Featured" checked={f.is_featured} onChange={(e) => set('is_featured', e.target.checked)} />
        </div>
      </section>

      <section className="admin-card space-y-4 p-4 sm:p-6">
        <h2 className="font-sans text-sm font-medium uppercase tracking-wider2">Size guide</h2>
        <Field label="Size guide (shown on the product page; leave empty to use the default size guide)" error={err('size_guide')}>
          <Textarea rows={5} value={f.size_guide} onChange={(e) => set('size_guide', e.target.value)} />
        </Field>
      </section>

      <section className="admin-card space-y-4 p-4 sm:p-6">
        <h2 className="font-sans text-sm font-medium uppercase tracking-wider2">Search engine listing</h2>
        <Field label="SEO title" htmlFor="seo_title" error={err('seo_title')} hint={`${f.seo_title.length}/70 — defaults to the product name`}><Input id="seo_title" maxLength={70} value={f.seo_title} onChange={(e) => set('seo_title', e.target.value)} /></Field>
        <Field label="Meta description" htmlFor="seo_description" error={err('seo_description')} hint={`${f.seo_description.length}/200`}><Textarea id="seo_description" rows={3} maxLength={200} value={f.seo_description} onChange={(e) => set('seo_description', e.target.value)} /></Field>
        <Field label="Target keywords (comma separated)" htmlFor="keywords" hint="Use phrases you have verified through your own keyword research."><Input id="keywords" value={kw} onChange={(e) => setKw(e.target.value)} /></Field>
      </section>

      {initial?.id && (
        <section className="admin-card border-red-200 p-4 sm:p-6">
          <h2 className="font-sans text-sm font-medium uppercase tracking-wider2 text-danger">Danger zone</h2>
          <p className="mt-2 text-sm text-stone-600">
            {orderCount > 0 ? `This product appears in ${orderCount} order line${orderCount === 1 ? '' : 's'}. Orders keep their own copy of the details, but we recommend archiving instead of deleting.` : 'Deleting removes the product, its variants and its images permanently.'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn-outline btn-sm" disabled={pending} onClick={() => submit('archived')}>Archive</button>
            <ConfirmButton title="Delete product" confirmLabel="Delete forever" message={`Permanently delete “${f.name}”?`} action={() => deleteProductAction(initial.id!)} onDone={(r) => r.ok && router.replace('/admin/products')}>Delete product</ConfirmButton>
          </div>
        </section>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-stone-200 bg-paper/95 px-4 py-3 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-end gap-2">
          <button type="button" className="btn-ghost btn-sm" onClick={() => router.push('/admin/products')} disabled={pending}>Cancel</button>
          {f.status !== 'published' && <button type="button" className="btn-outline btn-sm" disabled={pending} onClick={() => submit('published')}>Save & publish</button>}
          <button className="btn-primary btn-sm" disabled={pending}>{pending ? 'Saving…' : initial ? 'Save changes' : 'Create product'}</button>
        </div>
      </div>
    </form>
  );
}
