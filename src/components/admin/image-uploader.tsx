'use client';
import { useRef, useState } from 'react';
import { SmartImage } from '@/components/ui/smart-image';
import { useToast } from '@/components/ui/toast';
import { Spinner } from '@/components/ui/feedback';

export interface UploadedImage { url: string; public_id: string | null; alt_text?: string | null; color?: string | null }

const ACCEPT = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const MAX_MB = 10;

/**
 * Secure direct-to-Cloudinary uploader.
 *  1. asks OUR server for a short-lived signature (/api/cloudinary/sign: staff + per-folder permission + rate limit)
 *  2. uploads the file straight to Cloudinary (the API secret never reaches the browser)
 * Removing an image only removes it from the form; the server action that SAVES the form deletes orphaned assets,
 * so cancelling an edit never destroys a live image.
 */
export function ImageUploader({ folder, value, onChange, multiple = false, max = 12, withAlt = true, label = 'Images', aspect = 'aspect-[3/4]' }: {
  folder: 'products' | 'categories' | 'collections' | 'banners' | 'branding' | 'content';
  value: UploadedImage[];
  onChange: (next: UploadedImage[]) => void;
  multiple?: boolean; max?: number; withAlt?: boolean; label?: string; aspect?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const { toast } = useToast();

  async function uploadOne(file: File): Promise<UploadedImage | null> {
    if (!ACCEPT.includes(file.type)) { toast(`${file.name}: use JPG, PNG, WebP or AVIF.`, 'error'); return null; }
    if (file.size > MAX_MB * 1024 * 1024) { toast(`${file.name} is larger than ${MAX_MB} MB.`, 'error'); return null; }
    const signRes = await fetch('/api/cloudinary/sign', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ folder }) });
    const sign = await signRes.json();
    if (!signRes.ok) { toast(sign.error ?? 'Upload not allowed', 'error'); return null; }
    const fd = new FormData();
    fd.append('file', file);
    fd.append('api_key', sign.apiKey);
    fd.append('timestamp', String(sign.timestamp));
    fd.append('folder', sign.folder);
    fd.append('signature', sign.signature);
    const up = await fetch(sign.uploadUrl, { method: 'POST', body: fd });
    const json = await up.json();
    if (!up.ok) { toast(json?.error?.message ?? 'Upload failed', 'error'); return null; }
    return { url: json.secure_url as string, public_id: json.public_id as string, alt_text: '' };
  }

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    const room = multiple ? Math.max(0, max - value.length) : 1;
    const list = Array.from(files).slice(0, room);
    if (!list.length) { toast(`You can add up to ${max} images.`, 'error'); return; }
    setBusy(list.length);
    const results: UploadedImage[] = [];
    for (const f of list) {
      try {
        const r = await uploadOne(f);
        if (r) results.push(r);
      } catch { toast(`Could not upload ${f.name}`, 'error'); }
      setBusy((b) => b - 1);
    }
    if (results.length) onChange(multiple ? [...value, ...results] : [results[0]]);
    if (inputRef.current) inputRef.current.value = '';
  }

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="field-label !mb-0">{label}</span>
        <span className="text-xs text-stone-500">{multiple ? `${value.length}/${max}` : ''}</span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {value.map((img, i) => (
          <div key={img.public_id ?? img.url} className="group relative">
            <div className={`relative ${aspect} overflow-hidden border border-stone-200 bg-stone-50`}>
              <SmartImage src={img.url} alt={img.alt_text || 'Uploaded image preview'} fill sizes="200px" className="object-cover" />
              {multiple && i === 0 && <span className="absolute left-1.5 top-1.5 bg-ink px-1.5 py-0.5 text-[10px] uppercase tracking-wider2 text-paper">Cover</span>}
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-1">
              <div className="flex gap-1">
                {multiple && <>
                  <button type="button" className="btn-outline btn-sm !px-2 !py-1" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move earlier">←</button>
                  <button type="button" className="btn-outline btn-sm !px-2 !py-1" onClick={() => move(i, 1)} disabled={i === value.length - 1} aria-label="Move later">→</button>
                </>}
              </div>
              <button type="button" className="text-xs text-danger underline" onClick={() => onChange(value.filter((_, k) => k !== i))}>Remove</button>
            </div>
            {withAlt && (
              <input
                className="field-input mt-1.5 !py-1.5 text-xs" placeholder="Alt text (describe the image)" value={img.alt_text ?? ''}
                onChange={(e) => onChange(value.map((v, k) => (k === i ? { ...v, alt_text: e.target.value } : v)))}
                aria-label="Image alt text"
              />
            )}
          </div>
        ))}
        {(multiple ? value.length < max : value.length === 0) && (
          <button
            type="button" onClick={() => inputRef.current?.click()} disabled={busy > 0}
            className={`flex ${aspect} flex-col items-center justify-center gap-2 border border-dashed border-stone-300 text-xs text-stone-500 transition hover:border-ink hover:text-ink disabled:opacity-60`}
          >
            {busy > 0 ? <><Spinner /> Uploading…</> : <><span className="text-2xl leading-none">+</span>{multiple ? 'Add images' : value.length ? 'Replace' : 'Upload image'}</>}
          </button>
        )}
        {!multiple && value.length === 1 && (
          <button type="button" className="btn-outline btn-sm self-start" onClick={() => inputRef.current?.click()} disabled={busy > 0}>Replace image</button>
        )}
      </div>
      <input ref={inputRef} type="file" hidden accept={ACCEPT.join(',')} multiple={multiple} onChange={(e) => onFiles(e.target.files)} />
    </div>
  );
}
