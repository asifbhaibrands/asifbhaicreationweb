'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Field, Input, Select, Textarea, Checkbox } from '@/components/ui/form';
import { ImageUploader, type UploadedImage } from '@/components/admin/image-uploader';
import { ConfirmButton } from '@/components/ui/confirm-button';
import { Alert } from '@/components/ui/feedback';
import { useToast } from '@/components/ui/toast';
import { PLACEMENT_LABELS } from '@/lib/validation/admin-catalog';
import { saveBannerAction, deleteBannerAction } from '@/app/admin/(panel)/banners/actions';

export interface BannerFormData {
  id?: string; placement: 'hero' | 'promo' | 'editorial' | 'category_strip'; eyebrow: string; title: string; subtitle: string; cta_label: string; cta_url: string;
  image: UploadedImage[]; mobile_image: UploadedImage[]; text_theme: 'light' | 'dark'; sort_order: number; is_active: boolean; starts_at: string; ends_at: string;
}
const EMPTY: BannerFormData = { placement: 'hero', eyebrow: '', title: '', subtitle: '', cta_label: '', cta_url: '', image: [], mobile_image: [], text_theme: 'light', sort_order: 0, is_active: true, starts_at: '', ends_at: '' };


/** ISO (UTC) -> value for <input type="datetime-local"> in the browser's timezone */
export function toLocalInput(iso: string | null | undefined) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
const toIso = (v: string) => (v ? new Date(v).toISOString() : null);

export function BannerForm({ initial }: { initial: BannerFormData | null }) {
  const router = useRouter();
  const { toast } = useToast();
  const [f, setF] = useState<BannerFormData>(initial ?? EMPTY);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [pending, start] = useTransition();
  const set = <K extends keyof BannerFormData>(k: K, v: BannerFormData[K]) => setF((s) => ({ ...s, [k]: v }));
  const img = (a: UploadedImage[]) => (a[0] ? { url: a[0].url, public_id: a[0].public_id, alt_text: a[0].alt_text ?? null } : null);

  function submit() {
    start(async () => {
      setErrors({});
      const r = await saveBannerAction({
        id: f.id, placement: f.placement, eyebrow: f.eyebrow, title: f.title, subtitle: f.subtitle, cta_label: f.cta_label, cta_url: f.cta_url,
        image: img(f.image), mobile_image: img(f.mobile_image), text_theme: f.text_theme, sort_order: Number(f.sort_order) || 0, is_active: f.is_active,
        starts_at: toIso(f.starts_at), ends_at: toIso(f.ends_at),
      });
      if (!r.ok) { setErrors(r.fieldErrors ?? {}); toast(r.error, 'error'); return; }
      toast(r.message ?? 'Saved');
      router.replace('/admin/banners');
      router.refresh();
    });
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="admin-card mb-6 space-y-4 p-4 sm:p-6">
      <h2 className="font-sans text-sm font-medium uppercase tracking-wider2">{initial ? 'Edit banner' : 'New banner'}</h2>
      {Object.keys(errors).length > 0 && <Alert tone="danger">Please fix the highlighted fields.</Alert>}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Placement" htmlFor="b-pl" error={errors.placement}>
          <Select id="b-pl" value={f.placement} onChange={(e) => set('placement', e.target.value as BannerFormData['placement'])}>
            {Object.entries(PLACEMENT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        {f.placement !== 'hero' && <Field label="Text colour" htmlFor="b-th" hint="Light text suits dark images" error={errors.text_theme}>
          <Select id="b-th" value={f.text_theme} onChange={(e) => set('text_theme', e.target.value as 'light' | 'dark')}><option value="light">Light text</option><option value="dark">Dark text</option></Select>
        </Field>}
        <Field label="Sort order" htmlFor="b-so" hint="Lower numbers first"><Input id="b-so" type="number" value={f.sort_order} onChange={(e) => set('sort_order', Number(e.target.value))} /></Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Eyebrow (small text above the title)" htmlFor="b-ey" error={errors.eyebrow}><Input id="b-ey" maxLength={80} value={f.eyebrow} onChange={(e) => set('eyebrow', e.target.value)} /></Field>
        <Field label="Title" htmlFor="b-ti" error={errors.title}><Input id="b-ti" maxLength={160} value={f.title} onChange={(e) => set('title', e.target.value)} /></Field>
      </div>
      <Field label="Subtitle" htmlFor="b-su" error={errors.subtitle}><Textarea id="b-su" rows={2} maxLength={400} value={f.subtitle} onChange={(e) => set('subtitle', e.target.value)} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Button label" htmlFor="b-cl" error={errors.cta_label}><Input id="b-cl" maxLength={40} value={f.cta_label} onChange={(e) => set('cta_label', e.target.value)} /></Field>
        <Field label="Button link" htmlFor="b-cu" hint="A path such as /shop or a full https:// link" error={errors.cta_url}><Input id="b-cu" value={f.cta_url} onChange={(e) => set('cta_url', e.target.value)} /></Field>
      </div>
      {f.placement === 'hero' ? (
        <p className="text-sm text-stone-500">The hero shows text on a solid black background. Images are not used.</p>
      ) : <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <ImageUploader folder="banners" label="Desktop image (landscape)" value={f.image} onChange={(v) => set('image', v)} aspect="aspect-[16/9]" />
          {errors.image && <p className="field-error">{errors.image[0]}</p>}
        </div>
        <ImageUploader folder="banners" label="Mobile image (portrait, optional)" value={f.mobile_image} onChange={(v) => set('mobile_image', v)} aspect="aspect-[3/4]" withAlt={false} />
      </div>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Show from (optional)" htmlFor="b-sa" error={errors.starts_at}><Input id="b-sa" type="datetime-local" value={f.starts_at} onChange={(e) => set('starts_at', e.target.value)} /></Field>
        <Field label="Hide after (optional)" htmlFor="b-ea" error={errors.ends_at}><Input id="b-ea" type="datetime-local" value={f.ends_at} onChange={(e) => set('ends_at', e.target.value)} /></Field>
      </div>
      <Checkbox label="Active (visible on the homepage within its schedule)" checked={f.is_active} onChange={(e) => set('is_active', e.target.checked)} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>{initial?.id && (
          <ConfirmButton title="Delete banner" confirmLabel="Delete" message="Delete this banner and its images permanently?"
            action={() => deleteBannerAction(initial.id!)} onDone={(r) => { if (r.ok) { router.replace('/admin/banners'); router.refresh(); } }}>Delete</ConfirmButton>
        )}</div>
        <div className="flex gap-2">
          <button type="button" className="btn-ghost btn-sm" disabled={pending} onClick={() => router.replace('/admin/banners')}>Cancel</button>
          <button className="btn-primary btn-sm" disabled={pending}>{pending ? 'Saving…' : 'Save banner'}</button>
        </div>
      </div>
    </form>
  );
}
