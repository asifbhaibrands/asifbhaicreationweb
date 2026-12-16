'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Field, Input, Textarea, Checkbox } from '@/components/ui/form';
import { ImageUploader } from '@/components/admin/image-uploader';
import { Alert } from '@/components/ui/feedback';
import { useToast } from '@/components/ui/toast';
import { saveContentAction } from '@/app/admin/(panel)/content/actions';

type Obj = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function move<T>(arr: T[], i: number, d: -1 | 1): T[] {
  const j = i + d;
  if (j < 0 || j >= arr.length) return arr;
  const n = [...arr];
  [n[i], n[j]] = [n[j], n[i]];
  return n;
}

function MoveButtons({ i, len, onMove, onRemove }: { i: number; len: number; onMove: (d: -1 | 1) => void; onRemove: () => void }) {
  return (
    <div className="flex items-center gap-1">
      <button type="button" className="btn-outline btn-sm !px-2 !py-1" disabled={i === 0} onClick={() => onMove(-1)} aria-label="Move up">↑</button>
      <button type="button" className="btn-outline btn-sm !px-2 !py-1" disabled={i === len - 1} onClick={() => onMove(1)} aria-label="Move down">↓</button>
      <button type="button" className="ml-2 text-xs text-danger underline" onClick={onRemove}>Remove</button>
    </div>
  );
}

export function ContentEditor({ contentKey, initial }: { contentKey: string; initial: Obj }) {
  const router = useRouter();
  const { toast } = useToast();
  const [d, setD] = useState<Obj>(initial);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [pending, start] = useTransition();
  const set = (k: string, v: unknown) => setD((s) => ({ ...s, [k]: v }));
  const txt = (k: string, label: string, opts: { area?: number; hint?: string; max?: number } = {}) => (
    <Field label={label} htmlFor={`c-${k}`} hint={opts.hint} error={errors[k]}>
      {opts.area
        ? <Textarea id={`c-${k}`} rows={opts.area} maxLength={opts.max} value={d[k] ?? ''} onChange={(e) => set(k, e.target.value)} />
        : <Input id={`c-${k}`} maxLength={opts.max} value={d[k] ?? ''} onChange={(e) => set(k, e.target.value)} />}
    </Field>
  );

  function save() {
    start(async () => {
      setErrors({});
      const r = await saveContentAction(contentKey, d);
      if (!r.ok) { setErrors(r.fieldErrors ?? {}); toast(r.error, 'error'); return; }
      toast(r.message ?? 'Saved');
      router.refresh();
    });
  }

  let body: React.ReactNode = null;
  switch (contentKey) {
    case 'home.sections':
      body = (
        <div className="grid gap-4 sm:grid-cols-2">
          {txt('new_arrivals_title', 'New arrivals heading')}{txt('new_arrivals_subtitle', 'New arrivals subtitle')}
          {txt('best_sellers_title', 'Best sellers heading')}{txt('best_sellers_subtitle', 'Best sellers subtitle')}
          {txt('collections_title', 'Collections heading', { hint: 'Featured collections are chosen on the Collections page.' })}{txt('categories_title', 'Categories heading')}
          {txt('editorial_title', 'Editorial heading')}{txt('social_title', 'Social section heading')}
          <div className="sm:col-span-2">{txt('editorial_body', 'Editorial text', { area: 4 })}</div>
        </div>
      );
      break;
    case 'about':
      body = (
        <div className="space-y-4">
          {txt('headline', 'Headline')}
          {txt('body', 'Story (blank line starts a new paragraph)', { area: 12 })}
          <ImageUploader folder="content" label="Image" value={d.image_url ? [{ url: d.image_url, public_id: d.image_public_id || null, alt_text: d.image_alt }] : []} aspect="aspect-[4/5]" withAlt
            onChange={(v) => setD((s) => ({ ...s, image_url: v[0]?.url ?? '', image_public_id: v[0]?.public_id ?? '', image_alt: v[0]?.alt_text ?? '' }))} />
        </div>
      );
      break;
    case 'contact':
      body = (
        <div className="space-y-4">
          {txt('headline', 'Headline')}{txt('intro', 'Introduction', { area: 4 })}{txt('hours', 'Opening hours / response times', { area: 3 })}
          {txt('map_embed_url', 'Map embed URL (optional, https only)', { hint: 'The “src” of a Google Maps embed.' })}
        </div>
      );
      break;
    case 'faq': {
      const items: { question: string; answer: string }[] = d.items ?? [];
      const upd = (i: number, patch: Partial<{ question: string; answer: string }>) => set('items', items.map((x, k) => (k === i ? { ...x, ...patch } : x)));
      body = (
        <div className="space-y-3">
          {items.length === 0 && <p className="text-sm text-stone-500">No questions yet. The FAQ page stays empty until you add some.</p>}
          {items.map((it, i) => (
            <div key={i} className="rounded border border-stone-200 p-3">
              <div className="mb-2 flex items-center justify-between"><span className="text-xs uppercase tracking-wider2 text-stone-500">Question {i + 1}</span>
                <MoveButtons i={i} len={items.length} onMove={(dir) => set('items', move(items, i, dir))} onRemove={() => set('items', items.filter((_, k) => k !== i))} /></div>
              <Field label="Question" error={errors.items}><Input value={it.question} maxLength={300} onChange={(e) => upd(i, { question: e.target.value })} /></Field>
              <Field label="Answer" className="mt-3"><Textarea rows={3} maxLength={3000} value={it.answer} onChange={(e) => upd(i, { answer: e.target.value })} /></Field>
            </div>
          ))}
          <button type="button" className="btn-outline btn-sm" onClick={() => set('items', [...items, { question: '', answer: '' }])}>Add question</button>
        </div>
      );
      break;
    }
    case 'footer': {
      const cols: { title: string; links: { label: string; url: string }[] }[] = d.columns ?? [];
      const setCol = (i: number, c: (typeof cols)[number]) => set('columns', cols.map((x, k) => (k === i ? c : x)));
      body = (
        <div className="space-y-4">
          {txt('tagline', 'Tagline')}{txt('copyright', 'Copyright line', { hint: 'Leave empty to use the business name.' })}
          {cols.map((c, ci) => (
            <div key={ci} className="rounded border border-stone-200 p-3">
              <div className="mb-2 flex items-end gap-3">
                <Field label={`Column ${ci + 1} title`} className="flex-1"><Input value={c.title} maxLength={60} onChange={(e) => setCol(ci, { ...c, title: e.target.value })} /></Field>
                <MoveButtons i={ci} len={cols.length} onMove={(dir) => set('columns', move(cols, ci, dir))} onRemove={() => set('columns', cols.filter((_, k) => k !== ci))} />
              </div>
              {c.links.map((l, li) => (
                <div key={li} className="mb-2 grid grid-cols-[1fr_1fr_auto] items-center gap-2">
                  <Input aria-label="Link label" placeholder="Label" value={l.label} onChange={(e) => setCol(ci, { ...c, links: c.links.map((x, k) => (k === li ? { ...x, label: e.target.value } : x)) })} />
                  <Input aria-label="Link URL" placeholder="/shop or https://…" value={l.url} onChange={(e) => setCol(ci, { ...c, links: c.links.map((x, k) => (k === li ? { ...x, url: e.target.value } : x)) })} />
                  <button type="button" className="text-xs text-danger underline" onClick={() => setCol(ci, { ...c, links: c.links.filter((_, k) => k !== li) })}>Remove</button>
                </div>
              ))}
              <button type="button" className="btn-ghost btn-sm" onClick={() => setCol(ci, { ...c, links: [...c.links, { label: '', url: '' }] })}>Add link</button>
            </div>
          ))}
          {errors.columns && <p className="field-error">{errors.columns[0]}</p>}
          {cols.length < 4 && <button type="button" className="btn-outline btn-sm" onClick={() => set('columns', [...cols, { title: '', links: [] }])}>Add column</button>}
        </div>
      );
      break;
    }
    case 'newsletter':
      body = (
        <div className="space-y-4">
          <Checkbox label="Show the newsletter sign-up on the website" checked={!!d.enabled} onChange={(e) => set('enabled', e.target.checked)} />
          {txt('headline', 'Headline')}{txt('body', 'Text', { area: 3 })}{txt('button_label', 'Button label')}
        </div>
      );
      break;
    case 'announcement': {
      const msgs: string[] = d.messages ?? [];
      body = (
        <div className="space-y-3">
          <Checkbox label="Show the announcement bar" checked={!!d.enabled} onChange={(e) => set('enabled', e.target.checked)} />
          {msgs.map((m, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input aria-label={`Message ${i + 1}`} value={m} maxLength={160} onChange={(e) => set('messages', msgs.map((x, k) => (k === i ? e.target.value : x)))} />
              <MoveButtons i={i} len={msgs.length} onMove={(dir) => set('messages', move(msgs, i, dir))} onRemove={() => set('messages', msgs.filter((_, k) => k !== i))} />
            </div>
          ))}
          {errors.messages && <p className="field-error">{errors.messages[0]}</p>}
          {msgs.length < 6 && <button type="button" className="btn-outline btn-sm" onClick={() => set('messages', [...msgs, ''])}>Add message</button>}
          <p className="field-hint">Multiple messages rotate. Empty messages are not allowed.</p>
        </div>
      );
      break;
    }
    case 'size_guide':
      body = txt('body', 'Default size guide (used when a product has none)', { area: 14, hint: 'Plain text. Use a blank line between sections.' });
      break;
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} className="admin-card space-y-4 p-4 sm:p-6">
      {Object.keys(errors).length > 0 && <Alert tone="danger">Please fix the highlighted fields: {Object.entries(errors).map(([k, v]) => `${k.replace(/_/g, ' ')} — ${v[0]}`).join(' · ')}</Alert>}
      {body}
      <div className="flex justify-end"><button className="btn-primary btn-sm" disabled={pending}>{pending ? 'Saving…' : 'Save changes'}</button></div>
    </form>
  );
}
