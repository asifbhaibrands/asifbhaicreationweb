'use client';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { submitReviewAction } from '@/app/(store)/_actions/reviews';
import { useStore } from './providers';
import { Field, Input, Textarea } from '@/components/ui/form';
import { Alert } from '@/components/ui/feedback';

export function ReviewForm({ productId, path }: { productId: string; path: string }) {
  const { signedIn } = useStore();
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [errs, setErrs] = useState<Record<string, string[]>>({});
  const [pending, start] = useTransition();

  if (signedIn === false) return <p className="text-sm text-stone-600"><Link className="underline" href={`/login?next=${encodeURIComponent(path)}`}>Sign in</Link> to write a review.</p>;
  if (signedIn === null) return null;
  return (
    <form className="space-y-4" onSubmit={(e) => {
      e.preventDefault();
      start(async () => {
        const r = await submitReviewAction({ product_id: productId, rating, title, body });
        if (r.ok) { setMsg({ ok: true, text: r.message ?? 'Thank you!' }); setRating(0); setTitle(''); setBody(''); setErrs({}); }
        else { setMsg({ ok: false, text: r.error }); setErrs(r.fieldErrors ?? {}); }
      });
    }}>
      {msg && <Alert tone={msg.ok ? 'success' : 'danger'}>{msg.text}</Alert>}
      <Field label="Your rating" error={errs.rating}>
        <div className="flex gap-1" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}`}
              onMouseEnter={() => setHover(n)} onMouseLeave={() => setHover(0)} onClick={() => setRating(n)} className="text-2xl leading-none text-ink">
              {(hover || rating) >= n ? '★' : '☆'}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Title (optional)" htmlFor="rv-title" error={errs.title}><Input id="rv-title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></Field>
      <Field label="Review" htmlFor="rv-body" error={errs.body} required><Textarea id="rv-body" value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} /></Field>
      <button className="btn-primary" disabled={pending || rating === 0}>{pending ? 'Submitting…' : 'Submit review'}</button>
    </form>
  );
}
