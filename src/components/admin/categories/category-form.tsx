'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Field, Input, Select, Textarea, Checkbox } from '@/components/ui/form';
import { ImageUploader, type UploadedImage } from '@/components/admin/image-uploader';
import { ConfirmButton } from '@/components/ui/confirm-button';
import { Alert } from '@/components/ui/feedback';
import { useToast } from '@/components/ui/toast';
import { slugify } from '@/lib/format';
import { saveCategoryAction, deleteCategoryAction } from '@/app/admin/(panel)/categories/actions';

export interface CategoryFormData {
  id?: string; name: string; slug: string; parent_id: string | null; description: string; image: UploadedImage[];
  seo_title: string; seo_description: string; keywords: string; sort_order: number; is_visible: boolean;
}
const EMPTY: CategoryFormData = { name: '', slug: '', parent_id: null, description: '', image: [], seo_title: '', seo_description: '', keywords: '', sort_order: 0, is_visible: true };

export function CategoryForm({ initial, parents }: { initial: CategoryFormData | null; parents: { id: string; name: string }[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [f, setF] = useState<CategoryFormData>(initial ?? EMPTY);
  const [touched, setTouched] = useState(!!initial);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [pending, start] = useTransition();
  const set = <K extends keyof CategoryFormData>(k: K, v: CategoryFormData[K]) => setF((s) => ({ ...s, [k]: v }));

  function submit() {
    start(async () => {
      setErrors({});
      const r = await saveCategoryAction({
        id: f.id, name: f.name, slug: f.slug, parent_id: f.parent_id, description: f.description,
        image: f.image[0] ? { url: f.image[0].url, public_id: f.image[0].public_id, alt_text: f.image[0].alt_text ?? null } : null,
        seo_title: f.seo_title, seo_description: f.seo_description, keywords: f.keywords.split(',').map((k) => k.trim()).filter(Boolean),
        sort_order: Number(f.sort_order) || 0, is_visible: f.is_visible,
      });
      if (!r.ok) { setErrors(r.fieldErrors ?? {}); toast(r.error, 'error'); return; }
      toast(r.message ?? 'Saved');
      router.replace('/admin/categories');
      router.refresh();
    });
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="admin-card mb-6 space-y-4 p-4 sm:p-6">
      <h2 className="font-sans text-sm font-medium uppercase tracking-wider2">{initial ? 'Edit category' : 'New category'}</h2>
      {Object.keys(errors).length > 0 && <Alert tone="danger">Please fix the highlighted fields.</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="c-name" required error={errors.name}>
          <Input id="c-name" value={f.name} maxLength={120} onChange={(e) => { set('name', e.target.value); if (!touched) set('slug', slugify(e.target.value)); }} />
        </Field>
        <Field label="URL slug" htmlFor="c-slug" required error={errors.slug} hint={`/shop/${f.slug || 'category'}`}>
          <Input id="c-slug" value={f.slug} onChange={(e) => { setTouched(true); set('slug', slugify(e.target.value)); }} />
        </Field>
        <Field label="Parent category" htmlFor="c-parent" error={errors.parent_id}>
          <Select id="c-parent" value={f.parent_id ?? ''} onChange={(e) => set('parent_id', e.target.value || null)}>
            <option value="">None (top level)</option>
            {parents.filter((p) => p.id !== f.id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
        <Field label="Sort order" htmlFor="c-sort" hint="Lower numbers appear first" error={errors.sort_order}>
          <Input id="c-sort" type="number" value={f.sort_order} onChange={(e) => set('sort_order', Number(e.target.value))} />
        </Field>
      </div>
      <Field label="Description" htmlFor="c-desc" error={errors.description}><Textarea id="c-desc" rows={3} value={f.description} onChange={(e) => set('description', e.target.value)} /></Field>
      <ImageUploader folder="categories" label="Category image" value={f.image} onChange={(v) => set('image', v)} aspect="aspect-[4/5]" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="SEO title" htmlFor="c-st" hint={`${f.seo_title.length}/70`} error={errors.seo_title}><Input id="c-st" maxLength={70} value={f.seo_title} onChange={(e) => set('seo_title', e.target.value)} /></Field>
        <Field label="Keywords (comma separated)" htmlFor="c-kw"><Input id="c-kw" value={f.keywords} onChange={(e) => set('keywords', e.target.value)} /></Field>
      </div>
      <Field label="Meta description" htmlFor="c-sd" hint={`${f.seo_description.length}/200`} error={errors.seo_description}><Textarea id="c-sd" rows={2} maxLength={200} value={f.seo_description} onChange={(e) => set('seo_description', e.target.value)} /></Field>
      <Checkbox label="Visible in the shop" checked={f.is_visible} onChange={(e) => set('is_visible', e.target.checked)} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>{initial?.id && (
          <ConfirmButton title="Delete category" confirmLabel="Delete" message={`Delete “${f.name}”? Products in it become uncategorised and sub-categories move to the top level.`}
            action={() => deleteCategoryAction(initial.id!)} onDone={(r) => { if (r.ok) { router.replace('/admin/categories'); router.refresh(); } }}>Delete</ConfirmButton>
        )}</div>
        <div className="flex gap-2">
          <button type="button" className="btn-ghost btn-sm" disabled={pending} onClick={() => router.replace('/admin/categories')}>Cancel</button>
          <button className="btn-primary btn-sm" disabled={pending}>{pending ? 'Saving…' : 'Save category'}</button>
        </div>
      </div>
    </form>
  );
}
