'use client';
import { useState } from 'react';
import { useMoney, useStore } from './providers';

export function CouponBox() {
  const { coupon, setCoupon, items, quote } = useStore();
  const money = useMoney();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function apply(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy(true); setErr(null);
    try {
      const r = await fetch('/api/coupons/validate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, items }) });
      const j = await r.json();
      if (j.valid) { setCoupon(j.code); setCode(''); } else setErr(j.error ?? 'That coupon code is not valid.');
    } catch { setErr('Could not check the coupon. Please try again.'); }
    setBusy(false);
  }

  if (coupon) {
    return (
      <div className="flex items-center justify-between gap-3 border border-stone-300 px-4 py-3 text-sm">
        <div>
          <p className="font-medium uppercase tracking-wider2">{coupon}</p>
          <p className={`text-xs ${quote?.couponError ? 'text-danger' : 'text-success'}`}>{quote?.couponError ?? (quote?.coupon ? `You save ${money(quote.coupon.discount)}` : 'Applying…')}</p>
        </div>
        <button type="button" className="text-xs uppercase tracking-wider2 underline" onClick={() => setCoupon(null)}>Remove</button>
      </div>
    );
  }
  return (
    <form onSubmit={apply} noValidate>
      <label htmlFor="coupon" className="field-label">Coupon code</label>
      <div className="flex gap-2">
        <input id="coupon" className="field-input uppercase" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoComplete="off" maxLength={40} />
        <button className="btn-outline" disabled={busy || !code.trim()}>{busy ? '…' : 'Apply'}</button>
      </div>
      {err && <p className="field-error" role="alert">{err}</p>}
    </form>
  );
}

export function Totals() {
  const { quote } = useStore();
  const money = useMoney();
  if (!quote) return null;
  return (
    <dl className="space-y-2 text-sm">
      <div className="flex justify-between"><dt>Subtotal</dt><dd>{money(quote.subtotal)}</dd></div>
      {quote.discount > 0 && <div className="flex justify-between text-success"><dt>Discount ({quote.coupon?.code})</dt><dd>−{money(quote.discount)}</dd></div>}
      <div className="flex justify-between"><dt>Shipping</dt><dd>{quote.shipping === 0 ? 'Free' : money(quote.shipping)}</dd></div>
      {quote.freeShippingRemaining != null && quote.freeShippingRemaining > 0 && <p className="text-xs text-stone-500">Add {money(quote.freeShippingRemaining)} more for free shipping.</p>}
      <div className="flex justify-between border-t border-stone-200 pt-3 text-base font-medium"><dt>Total</dt><dd>{money(quote.total)}</dd></div>
    </dl>
  );
}
