'use client';
import { useActionState } from 'react';
import { trackOrderAction } from '../_actions/checkout';
import { useStore } from '@/components/store/providers';
import { OrderDetails } from '@/components/store/order-details';
import { Field, Input } from '@/components/ui/form';
import { Alert, Spinner } from '@/components/ui/feedback';

export function TrackForm() {
  const [state, action, pending] = useActionState(trackOrderAction, null);
  const { money } = useStore();
  return (
    <>
      <form action={action} className="mt-8 grid gap-4 sm:grid-cols-2" noValidate>
        <Field label="Order number" htmlFor="order_number"><Input id="order_number" name="order_number" placeholder="ABC-1001" required autoComplete="off" /></Field>
        <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" required autoComplete="email" /></Field>
        <div className="sm:col-span-2"><button className="btn-primary" disabled={pending}>{pending ? <Spinner /> : 'Track order'}</button></div>
      </form>
      {state && !state.ok && <Alert tone="danger" className="mt-6">{state.error}</Alert>}
      {state?.ok && <div className="mt-12 border-t border-stone-200 pt-10"><p className="eyebrow mb-6">Order {state.data.order_number}</p><OrderDetails o={state.data} money={money} /></div>}
    </>
  );
}
