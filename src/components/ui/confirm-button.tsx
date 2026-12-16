'use client';
import { useState, useTransition, type ReactNode } from 'react';
import { Modal } from './modal';
import { useToast } from './toast';
import type { ActionResult } from '@/lib/actions';

/** Button that asks for confirmation, runs a server action, and reports the result with a toast. */
export function ConfirmButton<T>({ children, title, message, confirmLabel = 'Confirm', action, onDone, className = 'btn-danger btn-sm', variant }: {
  children: ReactNode; title: string; message: string; confirmLabel?: string;
  action: () => Promise<ActionResult<T>>; onDone?: (r: ActionResult<T>) => void; className?: string; variant?: 'danger' | 'primary';
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const { toast } = useToast();
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>{children}</button>
      <Modal open={open} onClose={() => !pending && setOpen(false)} title={title} size="sm" footer={
        <>
          <button className="btn-ghost btn-sm" disabled={pending} onClick={() => setOpen(false)}>Cancel</button>
          <button
            className={variant === 'primary' ? 'btn-primary btn-sm' : 'btn-danger btn-sm'} disabled={pending}
            onClick={() => start(async () => {
              const r = await action();
              toast(r.ok ? (r.message ?? 'Done') : r.error, r.ok ? 'success' : 'error');
              if (r.ok) setOpen(false);
              onDone?.(r);
            })}
          >{pending ? 'Working…' : confirmLabel}</button>
        </>
      }>
        <p className="text-sm text-stone-600">{message}</p>
      </Modal>
    </>
  );
}
