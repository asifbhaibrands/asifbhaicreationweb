'use client';
import { useTransition } from 'react';
import { ConfirmButton } from '@/components/ui/confirm-button';
import { useToast } from '@/components/ui/toast';
import { deleteReview, setReviewStatus } from '@/app/admin/(panel)/reviews/actions';

export function ReviewActions({ id, status }: { id: string; status: string }) {
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const set = (s: 'approved' | 'rejected') => start(async () => { const r = await setReviewStatus({ id, status: s }); toast(r.ok ? (r.message ?? 'Updated') : r.error, r.ok ? 'success' : 'error'); });
  return (
    <div className="flex flex-wrap gap-2">
      {status !== 'approved' && <button className="btn-primary btn-sm" disabled={pending} onClick={() => set('approved')}>Approve</button>}
      {status !== 'rejected' && <button className="btn-outline btn-sm" disabled={pending} onClick={() => set('rejected')}>Reject</button>}
      <ConfirmButton title="Delete review?" message="This permanently removes the review." confirmLabel="Delete" className="btn-ghost btn-sm text-danger" action={() => deleteReview(id)}>Delete</ConfirmButton>
    </div>
  );
}
