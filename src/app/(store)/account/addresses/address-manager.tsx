'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Field, Input, Checkbox } from '@/components/ui/form';
import { Alert, EmptyState, Spinner } from '@/components/ui/feedback';
import { deleteAddressAction, saveAddressAction } from '../actions';

export interface AddressRow { id: string; label: string | null; full_name: string; phone: string; address_line: string; city: string; province: string; postal_code: string | null; country: string; is_default: boolean }

export function AddressManager({ addresses, defaultCountry }: { addresses: AddressRow[]; defaultCountry: string }) {
  const [editing, setEditing] = useState<AddressRow | 'new' | null>(null);
  const [pending, start] = useTransition();
  const [err, setErr] = useState('');
  const [fe, setFe] = useState<Record<string, string[]>>({});
  const router = useRouter();

  function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const cur = editing && editing !== 'new' ? editing : null;
    start(async () => {
      const r = await saveAddressAction({
        id: cur?.id, label: fd.get('label') || undefined, full_name: fd.get('full_name'), phone: fd.get('phone'), address_line: fd.get('address_line'),
        city: fd.get('city'), province: fd.get('province'), postal_code: fd.get('postal_code') || undefined, country: fd.get('country') || defaultCountry,
        is_default: fd.get('is_default') === 'on',
      });
      if (r.ok) { setEditing(null); setErr(''); setFe({}); router.refresh(); } else { setErr(r.error); setFe(r.fieldErrors ?? {}); }
    });
  }
  function remove(id: string) {
    start(async () => { const r = await deleteAddressAction(id); if (r.ok) router.refresh(); else setErr(r.error); });
  }

  if (editing) {
    const a = editing === 'new' ? null : editing;
    return (
      <form onSubmit={save} className="grid max-w-xl gap-4 sm:grid-cols-2" noValidate>
        <Field className="sm:col-span-2" label="Label (e.g. Home)" htmlFor="label"><Input id="label" name="label" defaultValue={a?.label ?? ''} maxLength={40} /></Field>
        <Field label="Full name" htmlFor="full_name" error={fe.full_name} required><Input id="full_name" name="full_name" defaultValue={a?.full_name} autoComplete="name" required /></Field>
        <Field label="Phone" htmlFor="phone" error={fe.phone} required><Input id="phone" name="phone" type="tel" defaultValue={a?.phone} autoComplete="tel" required /></Field>
        <Field className="sm:col-span-2" label="Address" htmlFor="address_line" error={fe.address_line} required><Input id="address_line" name="address_line" defaultValue={a?.address_line} autoComplete="street-address" required /></Field>
        <Field label="City" htmlFor="city" error={fe.city} required><Input id="city" name="city" defaultValue={a?.city} autoComplete="address-level2" required /></Field>
        <Field label="Province" htmlFor="province" error={fe.province} required><Input id="province" name="province" defaultValue={a?.province} autoComplete="address-level1" required /></Field>
        <Field label="Postal code" htmlFor="postal_code"><Input id="postal_code" name="postal_code" defaultValue={a?.postal_code ?? ''} autoComplete="postal-code" /></Field>
        <Field label="Country" htmlFor="country"><Input id="country" name="country" defaultValue={a?.country ?? defaultCountry} /></Field>
        <Checkbox className="sm:col-span-2" name="is_default" label="Use as my default address" defaultChecked={a?.is_default} />
        {err && <Alert tone="danger" className="sm:col-span-2">{err}</Alert>}
        <div className="flex gap-3 sm:col-span-2">
          <button className="btn-primary" disabled={pending}>{pending ? <Spinner /> : 'Save address'}</button>
          <button type="button" className="btn-ghost" onClick={() => { setEditing(null); setErr(''); }}>Cancel</button>
        </div>
      </form>
    );
  }
  return (
    <div>
      {err && <Alert tone="danger" className="mb-4">{err}</Alert>}
      {addresses.length === 0 ? <EmptyState title="No saved addresses" body="Add one to speed up checkout." /> : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {addresses.map((a) => (
            <li key={a.id} className="border border-stone-200 p-5 text-sm">
              <p className="font-medium">{a.label || a.full_name}{a.is_default && <span className="ml-2 text-[10px] uppercase tracking-wider2 text-stone-500">Default</span>}</p>
              <address className="mt-2 not-italic text-stone-600">{a.full_name}<br />{a.address_line}<br />{a.city}, {a.province} {a.postal_code}<br />{a.country}<br />{a.phone}</address>
              <div className="mt-4 flex gap-4 text-[12px] uppercase tracking-wider2">
                <button className="underline" onClick={() => setEditing(a)}>Edit</button>
                <button className="underline" disabled={pending} onClick={() => remove(a.id)}>Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <button className="btn-outline mt-6" onClick={() => setEditing('new')}>Add an address</button>
    </div>
  );
}
