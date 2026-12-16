'use client';
import { useState, useTransition } from 'react';
import { Textarea } from '@/components/ui/form';
import { ConfirmButton } from '@/components/ui/confirm-button';
import { useToast } from '@/components/ui/toast';
import { saveCustomerNotes, setCustomerStatus } from '@/app/admin/(panel)/customers/actions';

export function CustomerControls({ id, status, notes }: { id: string; status: string; notes: string }) {
  const [text, setText] = useState(notes);
  const [pending, start] = useTransition();
  const { toast } = useToast();
  const blocked = status === 'blocked';
  return (
    <div className="space-y-6">
      <section className="admin-card p-4 sm:p-5">
        <h2 className="font-sans text-sm font-medium uppercase tracking-wider2">Account status</h2>
        <p className="mt-2 text-sm text-stone-600">{blocked ? 'This customer is blocked and cannot place new orders.' : 'This customer can place orders normally.'}</p>
        <div className="mt-4">
          <ConfirmButton variant={blocked ? 'primary' : 'danger'} className={blocked ? 'btn-outline btn-sm w-full' : 'btn-danger btn-sm w-full'}
            title={blocked ? 'Unblock customer?' : 'Block customer?'} confirmLabel={blocked ? 'Unblock' : 'Block'}
            message={blocked ? 'They will be able to order again.' : 'They will no longer be able to place orders. Existing orders are not affected.'}
            action={() => setCustomerStatus({ customerId: id, status: blocked ? 'active' : 'blocked' })}>{blocked ? 'Unblock customer' : 'Block customer'}</ConfirmButton>
        </div>
      </section>
      <section className="admin-card p-4 sm:p-5">
        <h2 className="font-sans text-sm font-medium uppercase tracking-wider2">Internal notes</h2>
        <Textarea className="mt-3" rows={5} value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} placeholder="Private notes about this customer" />
        <button className="btn-outline btn-sm mt-3" disabled={pending || text === notes}
          onClick={() => start(async () => { const r = await saveCustomerNotes({ customerId: id, notes: text }); toast(r.ok ? 'Notes saved' : r.error, r.ok ? 'success' : 'error'); })}>Save notes</button>
      </section>
    </div>
  );
}
