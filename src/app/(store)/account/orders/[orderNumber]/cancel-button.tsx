'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { cancelMyOrderAction } from '../../../_actions/checkout';
import { Alert, Spinner } from '@/components/ui/feedback';

export function CancelOrderButton({ orderNumber }: { orderNumber: string }) {
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState('');
  const router = useRouter();
  return (
    <div>
      {!confirm ? (
        <button className="btn-outline btn-sm" onClick={() => setConfirm(true)}>Cancel this order</button>
      ) : (
        <div className="space-y-3">
          <p className="text-sm">Cancel order {orderNumber}? Reserved items will be released.</p>
          <div className="flex gap-3">
            <button className="btn-danger btn-sm" disabled={pending} onClick={() => start(async () => {
              const r = await cancelMyOrderAction(orderNumber);
              if (r.ok) router.refresh(); else setErr(r.error);
            })}>{pending ? <Spinner /> : 'Yes, cancel order'}</button>
            <button className="btn-ghost btn-sm" onClick={() => setConfirm(false)} disabled={pending}>Keep order</button>
          </div>
        </div>
      )}
      {err && <Alert tone="danger" className="mt-3">{err}</Alert>}
    </div>
  );
}
