'use client';
import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useStore, useMoney } from '@/components/store/providers';
import { CouponBox, Totals } from '@/components/store/coupon-box';
import { SmartImage } from '@/components/ui/smart-image';
import { Alert, EmptyState, Spinner } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { placeOrderAction, type CheckoutPrefill } from '../_actions/checkout';

interface Methods { cod: boolean; online: boolean; onlineLabel: string }

export function CheckoutClient({ prefill, methods, country, unavailable }: { prefill: CheckoutPrefill | null; methods: Methods; country: string; unavailable: boolean }) {
  const { items, quote, coupon, signedIn } = useStore();
  const money = useMoney();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  const [fe, setFe] = useState<Record<string, string[]>>({});
  const [badVariant, setBadVariant] = useState<string | null>(null);
  const [method, setMethod] = useState<'cod' | 'online'>(methods.cod ? 'cod' : 'online');
  const def = prefill?.addresses.find((a) => a.is_default) ?? prefill?.addresses[0];
  const [addrId, setAddrId] = useState(def?.id ?? '');
  const addr = prefill?.addresses.find((a) => a.id === addrId);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const v = (k: 'name' | 'phone' | 'address' | 'city' | 'province' | 'postal_code') => {
    if (addr) return ({ name: addr.full_name, phone: addr.phone, address: addr.address_line, city: addr.city, province: addr.province, postal_code: addr.postal_code ?? '' })[k];
    return k === 'name' ? prefill?.name ?? '' : k === 'phone' ? prefill?.phone ?? '' : '';
  };

  if (!mounted) return <div className="container-page py-16"><Spinner /></div>;
  if (items.length === 0) {
    return <div className="container-page py-10"><EmptyState title="Your bag is empty" body="Add something you love before checking out." action={<Link href="/shop" className="btn-primary">Continue shopping</Link>} /></div>;
  }
  const blocked = !quote || quote.lines.length === 0 || quote.lines.some((l) => !l.available || l.requestedQuantity > l.quantity);
  const noMethods = !methods.cod && !methods.online;

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError(''); setFe({}); setBadVariant(null);
    start(async () => {
      const r = await placeOrderAction({
        name: fd.get('name'), email: fd.get('email'), phone: fd.get('phone'), address: fd.get('address'), city: fd.get('city'),
        province: fd.get('province'), postal_code: fd.get('postal_code'), note: fd.get('note'), payment_method: method, coupon: coupon ?? '', items,
      });
      if (r.ok) {
        // online payments leave the site for the gateway; COD goes to the confirmation page (which clears the bag)
        if (/^https?:\/\//.test(r.data.redirectUrl)) window.location.assign(r.data.redirectUrl); else router.push(r.data.redirectUrl);
        return;
      }
      setError(r.error); setFe(r.fieldErrors ?? {});
      if (r.outOfStockVariantId) setBadVariant(r.outOfStockVariantId);
    });
  }

  return (
    <div className="container-page py-8 sm:py-12">
      <h1 className="font-display text-4xl sm:text-5xl">Checkout</h1>
      {!signedIn && signedIn !== null && <p className="mt-3 text-sm text-stone-600">Checking out as a guest. <Link href="/login?next=/checkout" className="underline">Sign in</Link> for faster checkout and order history.</p>}
      {unavailable && <Alert tone="warning" className="mt-6">The store is temporarily not accepting orders. Please try again later.</Alert>}
      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_400px] lg:gap-16">
        <form onSubmit={submit} className="space-y-10" noValidate>
          {prefill && prefill.addresses.length > 0 && (
            <Field label="Saved address" htmlFor="saved">
              <Select id="saved" value={addrId} onChange={(e) => setAddrId(e.target.value)}>
                {prefill.addresses.map((a) => <option key={a.id} value={a.id}>{a.label || a.full_name} - {a.address_line}, {a.city}</option>)}
                <option value="">Enter a new address</option>
              </Select>
            </Field>
          )}
          <fieldset key={addrId} className="grid gap-4 sm:grid-cols-2">
            <legend className="mb-4 font-display text-2xl">Contact & delivery</legend>
            <Field label="Full name" htmlFor="name" error={fe.name} required><Input id="name" name="name" defaultValue={v('name')} autoComplete="name" required /></Field>
            <Field label="Phone" htmlFor="phone" error={fe.phone} required><Input id="phone" name="phone" type="tel" defaultValue={v('phone')} autoComplete="tel" required /></Field>
            <Field className="sm:col-span-2" label="Email" htmlFor="email" error={fe.email} hint="We use this to look up your order." required>
              <Input id="email" name="email" type="email" defaultValue={prefill?.email ?? ''} readOnly={!!prefill?.email} autoComplete="email" required />
            </Field>
            <Field className="sm:col-span-2" label="Address" htmlFor="address" error={fe.address} required><Input id="address" name="address" defaultValue={v('address')} autoComplete="street-address" required /></Field>
            <Field label="City" htmlFor="city" error={fe.city} required><Input id="city" name="city" defaultValue={v('city')} autoComplete="address-level2" required /></Field>
            <Field label="Province" htmlFor="province" error={fe.province} required><Input id="province" name="province" defaultValue={v('province')} autoComplete="address-level1" required /></Field>
            <Field label="Postal code" htmlFor="postal_code" error={fe.postal_code}><Input id="postal_code" name="postal_code" defaultValue={v('postal_code')} autoComplete="postal-code" /></Field>
            <Field label="Country" htmlFor="country"><Input id="country" value={country} disabled readOnly /></Field>
            <Field className="sm:col-span-2" label="Order note (optional)" htmlFor="note" error={fe.note}><Textarea id="note" name="note" rows={3} maxLength={500} /></Field>
          </fieldset>

          <fieldset>
            <legend className="mb-4 font-display text-2xl">Payment</legend>
            {noMethods ? <Alert tone="warning">No payment method is currently available. Please contact us to place your order.</Alert> : (
              <div className="space-y-3">
                {methods.cod && (
                  <label className={`flex cursor-pointer items-start gap-3 border p-4 text-sm ${method === 'cod' ? 'border-ink' : 'border-stone-300'}`}>
                    <input type="radio" name="pm" checked={method === 'cod'} onChange={() => setMethod('cod')} className="mt-1 accent-ink" />
                    <span><span className="block font-medium">Cash on delivery</span><span className="text-stone-500">Pay in cash when your order arrives.</span></span>
                  </label>
                )}
                {methods.online && (
                  <label className={`flex cursor-pointer items-start gap-3 border p-4 text-sm ${method === 'online' ? 'border-ink' : 'border-stone-300'}`}>
                    <input type="radio" name="pm" checked={method === 'online'} onChange={() => setMethod('online')} className="mt-1 accent-ink" />
                    <span><span className="block font-medium">{methods.onlineLabel}</span><span className="text-stone-500">You will be redirected to our payment partner to complete the payment securely.</span></span>
                  </label>
                )}
              </div>
            )}
          </fieldset>

          {error && <Alert tone="danger">{error}</Alert>}
          <button className="btn-primary w-full sm:w-auto sm:min-w-64" disabled={pending || blocked || noMethods || unavailable}>
            {pending ? <Spinner /> : method === 'online' ? 'Continue to payment' : 'Place order'}
          </button>
          {blocked && quote && <p className="text-xs text-danger">Some items are unavailable. <Link href="/cart" className="underline">Review your bag</Link>.</p>}
        </form>

        <aside className="h-fit space-y-6 bg-stone-50 p-6 lg:sticky lg:top-28" aria-label="Order summary">
          <h2 className="font-display text-2xl">Order summary</h2>
          <ul className="divide-y divide-stone-200">
            {quote?.lines.map((l) => (
              <li key={l.variantId} className={`flex gap-3 py-3 text-sm ${badVariant === l.variantId || !l.available ? 'bg-red-50' : ''}`}>
                <div className="relative aspect-[3/4] w-14 shrink-0 bg-stone-100"><SmartImage src={l.image} alt={l.name} fill sizes="56px" className="object-cover" /></div>
                <div className="min-w-0 flex-1">
                  <p className="truncate">{l.name}</p>
                  <p className="text-xs text-stone-500">{[l.size, l.color].filter(Boolean).join(' · ')} · Qty {l.quantity}</p>
                  {(badVariant === l.variantId || !l.available) && <p className="text-xs text-danger">{l.available ? 'Not enough stock for this quantity.' : 'No longer available - remove it from your bag.'}</p>}
                </div>
                <p>{money(l.lineTotal)}</p>
              </li>
            ))}
          </ul>
          <CouponBox />
          <Totals />
        </aside>
      </div>
    </div>
  );
}
