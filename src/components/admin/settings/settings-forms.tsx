'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Field, Input, Select, Textarea, Switch } from '@/components/ui/form';
import { ImageUploader } from '@/components/admin/image-uploader';
import { Alert } from '@/components/ui/feedback';
import { useToast } from '@/components/ui/toast';
import type { BusinessSettings } from '@/lib/types';
import { saveSettingsAction } from '@/app/admin/(panel)/settings/actions';

type Section = keyof BusinessSettings;

function useSection<S extends Section>(section: S, initial: BusinessSettings[S]) {
  const router = useRouter();
  const { toast } = useToast();
  const [d, setD] = useState<BusinessSettings[S]>(initial);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [pending, start] = useTransition();
  const set = <K extends keyof BusinessSettings[S]>(k: K, v: BusinessSettings[S][K]) => setD((s) => ({ ...s, [k]: v }));
  const save = () => start(async () => {
    setErrors({});
    const r = await saveSettingsAction(section, d);
    if (!r.ok) { setErrors(r.fieldErrors ?? {}); toast(r.error, 'error'); return; }
    toast(r.message ?? 'Saved');
    router.refresh();
  });
  return { d, set, setD, errors, pending, save };
}

function Shell({ children, errors, pending, onSave }: { children: React.ReactNode; errors: Record<string, string[]>; pending: boolean; onSave: () => void }) {
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(); }} className="admin-card space-y-4 p-4 sm:p-6">
      {Object.keys(errors).length > 0 && <Alert tone="danger">Please fix: {Object.entries(errors).map(([k, v]) => `${k.replace(/_/g, ' ')} — ${v[0]}`).join(' · ')}</Alert>}
      {children}
      <div className="flex justify-end"><button className="btn-primary btn-sm" disabled={pending}>{pending ? 'Saving…' : 'Save changes'}</button></div>
    </form>
  );
}

export function GeneralForm({ initial }: { initial: BusinessSettings['general'] }) {
  const { d, set, errors, pending, save } = useSection('general', initial);
  return (
    <Shell errors={errors} pending={pending} onSave={save}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Business name" htmlFor="g-bn" required error={errors.business_name}><Input id="g-bn" value={d.business_name} onChange={(e) => set('business_name', e.target.value)} /></Field>
        <Field label="Boutique name (shown on the site)" htmlFor="g-bo" required error={errors.boutique_name}><Input id="g-bo" value={d.boutique_name} onChange={(e) => set('boutique_name', e.target.value)} /></Field>
        <Field label="Business email" htmlFor="g-em" error={errors.email}><Input id="g-em" type="email" value={d.email} onChange={(e) => set('email', e.target.value)} /></Field>
        <Field label="Contact number" htmlFor="g-ph" error={errors.phone}><Input id="g-ph" inputMode="tel" value={d.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
        <Field label="WhatsApp number" htmlFor="g-wa" hint="With country code, e.g. +92 300 0000000" error={errors.whatsapp}><Input id="g-wa" inputMode="tel" value={d.whatsapp} onChange={(e) => set('whatsapp', e.target.value)} /></Field>
      </div>
      <Field label="Business description" htmlFor="g-de" error={errors.description}><Textarea id="g-de" rows={3} maxLength={500} value={d.description} onChange={(e) => set('description', e.target.value)} /></Field>
    </Shell>
  );
}

export function AddressForm({ initial }: { initial: BusinessSettings['address'] }) {
  const { d, set, errors, pending, save } = useSection('address', initial);
  // keep what is typed as text ("-", "24.") and let the server validate and convert it
  const coord = (k: 'latitude' | 'longitude', v: string) => set(k, (v === '' ? null : v) as unknown as number | null);
  return (
    <Shell errors={errors} pending={pending} onSave={save}>
      <p className="text-sm text-stone-500">Shown in the website footer and on the Contact page. To hide it, clear the address, city, map link and coordinates, then save.</p>
      <Field label="Complete address" htmlFor="a-ad" error={errors.address_line}><Textarea id="a-ad" rows={3} maxLength={300} value={d.address_line} onChange={(e) => set('address_line', e.target.value)} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="City" htmlFor="a-ci" error={errors.city}><Input id="a-ci" value={d.city} onChange={(e) => set('city', e.target.value)} /></Field>
        <Field label="Province" htmlFor="a-pr" error={errors.province}><Input id="a-pr" value={d.province} onChange={(e) => set('province', e.target.value)} /></Field>
        <Field label="Postal code" htmlFor="a-pc" error={errors.postal_code}><Input id="a-pc" value={d.postal_code} onChange={(e) => set('postal_code', e.target.value)} /></Field>
        <Field label="Country" htmlFor="a-co" error={errors.country}><Input id="a-co" value={d.country} onChange={(e) => set('country', e.target.value)} /></Field>
      </div>
      <Field label="Google Maps link" htmlFor="a-mu" hint="In Google Maps choose Share, then Copy link" error={errors.google_maps_url}><Input id="a-mu" type="url" inputMode="url" value={d.google_maps_url} onChange={(e) => set('google_maps_url', e.target.value)} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Latitude (optional)" htmlFor="a-la" error={errors.latitude}><Input id="a-la" inputMode="decimal" value={d.latitude ?? ''} onChange={(e) => coord('latitude', e.target.value)} /></Field>
        <Field label="Longitude (optional)" htmlFor="a-lo" error={errors.longitude}><Input id="a-lo" inputMode="decimal" value={d.longitude ?? ''} onChange={(e) => coord('longitude', e.target.value)} /></Field>
      </div>
    </Shell>
  );
}

export function BrandingForm({ initial }: { initial: BusinessSettings['branding'] }) {
  const { d, setD, set, errors, pending, save } = useSection('branding', initial);
  const one = (urlK: 'logo_url' | 'footer_logo_url' | 'favicon_url', idK: 'logo_public_id' | 'footer_logo_public_id' | 'favicon_public_id', label: string, aspect: string) => (
    <ImageUploader folder="branding" label={label} withAlt={false} aspect={aspect} value={d[urlK] ? [{ url: d[urlK], public_id: d[idK] || null }] : []}
      onChange={(v) => setD((s) => ({ ...s, [urlK]: v[0]?.url ?? '', [idK]: v[0]?.public_id ?? '' }))} />
  );
  return (
    <Shell errors={errors} pending={pending} onSave={save}>
      <div className="grid gap-6 sm:grid-cols-3">
        {one('logo_url', 'logo_public_id', 'Main logo', 'aspect-square')}
        {one('footer_logo_url', 'footer_logo_public_id', 'Footer logo', 'aspect-square')}
        {one('favicon_url', 'favicon_public_id', 'Favicon (square, 512px+)', 'aspect-square')}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {(['primary_color', 'accent_color'] as const).map((k) => (
          <Field key={k} label={k === 'primary_color' ? 'Primary colour' : 'Accent colour'} error={errors[k]}>
            <div className="flex gap-2">
              <input type="color" aria-label="Colour picker" className="h-[46px] w-12 shrink-0 cursor-pointer border border-stone-300 bg-paper p-0.5" value={/^#[0-9a-fA-F]{6}$/.test(d[k]) ? d[k] : '#000000'} onChange={(e) => set(k, e.target.value)} />
              <Input value={d[k]} onChange={(e) => set(k, e.target.value)} />
            </div>
          </Field>
        ))}
      </div>
    </Shell>
  );
}

export function SocialForm({ initial }: { initial: BusinessSettings['social'] }) {
  const { d, set, errors, pending, save } = useSection('social', initial);
  return (
    <Shell errors={errors} pending={pending} onSave={save}>
      <div className="grid gap-4 sm:grid-cols-2">
        {(['instagram', 'facebook', 'tiktok', 'pinterest', 'youtube'] as const).map((k) => (
          <Field key={k} label={k[0].toUpperCase() + k.slice(1)} error={errors[k]} hint="Full https:// link"><Input value={d[k]} onChange={(e) => set(k, e.target.value)} /></Field>
        ))}
      </div>
      <div>
        <span className="field-label">Other links</span>
        {d.other.map((o, i) => (
          <div key={i} className="mb-2 grid grid-cols-[1fr_2fr_auto] items-center gap-2">
            <Input aria-label="Label" placeholder="Label" value={o.label} onChange={(e) => set('other', d.other.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} />
            <Input aria-label="URL" placeholder="https://…" value={o.url} onChange={(e) => set('other', d.other.map((x, k) => (k === i ? { ...x, url: e.target.value } : x)))} />
            <button type="button" className="text-xs text-danger underline" onClick={() => set('other', d.other.filter((_, k) => k !== i))}>Remove</button>
          </div>
        ))}
        {errors.other && <p className="field-error">{errors.other[0]}</p>}
        {d.other.length < 8 && <button type="button" className="btn-outline btn-sm" onClick={() => set('other', [...d.other, { label: '', url: '' }])}>Add link</button>}
      </div>
    </Shell>
  );
}

export function StoreForm({ initial, onlineAvailable }: { initial: BusinessSettings['store']; onlineAvailable: boolean }) {
  const { d, set, errors, pending, save } = useSection('store', initial);
  return (
    <Shell errors={errors} pending={pending} onSave={save}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Currency code" htmlFor="s-cu" hint="e.g. PKR" error={errors.currency}><Input id="s-cu" maxLength={3} value={d.currency} onChange={(e) => set('currency', e.target.value.toUpperCase())} /></Field>
        <Field label="Locale" htmlFor="s-lo" hint="e.g. en-PK" error={errors.currency_locale}><Input id="s-lo" value={d.currency_locale} onChange={(e) => set('currency_locale', e.target.value)} /></Field>
        <Field label="Display" htmlFor="s-di" error={errors.currency_display}>
          <Select id="s-di" value={d.currency_display} onChange={(e) => set('currency_display', e.target.value as typeof d.currency_display)}>
            <option value="code">Code (PKR 1,000)</option><option value="symbol">Symbol</option><option value="narrowSymbol">Narrow symbol</option>
          </Select>
        </Field>
        <Field label="Default shipping charge" htmlFor="s-sh" error={errors.default_shipping}><Input id="s-sh" inputMode="decimal" value={String(d.default_shipping)} onChange={(e) => set('default_shipping', e.target.value as unknown as number)} /></Field>
        <Field label="Free shipping from" htmlFor="s-fs" hint="Leave empty for no free shipping" error={errors.free_shipping_threshold}><Input id="s-fs" inputMode="decimal" value={d.free_shipping_threshold == null ? '' : String(d.free_shipping_threshold)} onChange={(e) => set('free_shipping_threshold', (e.target.value === '' ? null : e.target.value) as unknown as number | null)} /></Field>
        <Field label="Default low-stock level" htmlFor="s-ls" error={errors.low_stock_default}><Input id="s-ls" type="number" min={0} value={d.low_stock_default} onChange={(e) => set('low_stock_default', Number(e.target.value))} /></Field>
      </div>
      <div className="grid gap-4 border-t border-stone-100 pt-4 sm:grid-cols-2">
        <Switch label="Store is open for orders" checked={d.store_available} onChange={(v) => set('store_available', v)} />
        <Switch label="Maintenance mode (shows a notice, blocks checkout)" checked={d.maintenance_mode} onChange={(v) => set('maintenance_mode', v)} />
        <Switch label="Cash on delivery" checked={d.cod_enabled} onChange={(v) => set('cod_enabled', v)} />
        <Switch label="Automatically confirm new COD orders" checked={d.auto_confirm_cod} onChange={(v) => set('auto_confirm_cod', v)} />
        <div>
          <Switch label="Online payment" checked={d.online_payment_enabled && onlineAvailable} disabled={!onlineAvailable} onChange={(v) => set('online_payment_enabled', v)} />
          {!onlineAvailable && <p className="field-hint">No payment provider is configured on the server yet, so online payment cannot be offered. Once a provider is connected (see the payments documentation) this switch becomes available.</p>}
        </div>
        <Field label="Online payment label" htmlFor="s-ol" error={errors.online_payment_label}><Input id="s-ol" maxLength={40} value={d.online_payment_label} onChange={(e) => set('online_payment_label', e.target.value)} /></Field>
      </div>
    </Shell>
  );
}

const POLICIES: { k: keyof BusinessSettings['policies']; label: string }[] = [
  { k: 'privacy', label: 'Privacy policy' }, { k: 'terms', label: 'Terms and conditions' }, { k: 'returns', label: 'Return policy' },
  { k: 'refunds', label: 'Refund policy' }, { k: 'shipping', label: 'Shipping policy' },
];
export function PoliciesForm({ initial }: { initial: BusinessSettings['policies'] }) {
  const { d, set, errors, pending, save } = useSection('policies', initial);
  return (
    <Shell errors={errors} pending={pending} onSave={save}>
      <p className="text-sm text-stone-500">Plain text; a blank line starts a new paragraph. An empty policy is not shown on the website. Have your policies reviewed for your legal requirements.</p>
      {POLICIES.map((p) => <Field key={p.k} label={p.label} htmlFor={`p-${p.k}`} error={errors[p.k]}><Textarea id={`p-${p.k}`} rows={8} value={d[p.k]} onChange={(e) => set(p.k, e.target.value)} /></Field>)}
    </Shell>
  );
}

export function SeoForm({ initial }: { initial: BusinessSettings['seo'] }) {
  const { d, setD, set, errors, pending, save } = useSection('seo', initial);
  return (
    <Shell errors={errors} pending={pending} onSave={save}>
      <Field label="Default title" htmlFor="o-ti" hint={`${d.default_title.length}/70`} error={errors.default_title}><Input id="o-ti" maxLength={70} value={d.default_title} onChange={(e) => set('default_title', e.target.value)} /></Field>
      <Field label="Default meta description" htmlFor="o-de" hint={`${d.default_description.length}/200`} error={errors.default_description}><Textarea id="o-de" rows={3} maxLength={200} value={d.default_description} onChange={(e) => set('default_description', e.target.value)} /></Field>
      <ImageUploader folder="branding" label="Default social sharing image (1200×630 recommended)" withAlt={false} aspect="aspect-[1200/630]" value={d.og_image_url ? [{ url: d.og_image_url, public_id: null }] : []}
        onChange={(v) => setD((s) => ({ ...s, og_image_url: v[0]?.url ?? '' }))} />
      <Field label="Organisation name" htmlFor="o-on" required error={errors.organization_name}><Input id="o-on" value={d.organization_name} onChange={(e) => set('organization_name', e.target.value)} /></Field>
      <div>
        <span className="field-label">Official profiles (sameAs)</span>
        {d.organization_same_as.map((u, i) => (
          <div key={i} className="mb-2 flex items-center gap-2">
            <Input aria-label={`Profile link ${i + 1}`} placeholder="https://…" value={u} onChange={(e) => set('organization_same_as', d.organization_same_as.map((x, k) => (k === i ? e.target.value : x)))} />
            <button type="button" className="text-xs text-danger underline" onClick={() => set('organization_same_as', d.organization_same_as.filter((_, k) => k !== i))}>Remove</button>
          </div>
        ))}
        {errors.organization_same_as && <p className="field-error">{errors.organization_same_as[0]}</p>}
        {d.organization_same_as.length < 10 && <button type="button" className="btn-outline btn-sm" onClick={() => set('organization_same_as', [...d.organization_same_as, ''])}>Add profile</button>}
      </div>
    </Shell>
  );
}
