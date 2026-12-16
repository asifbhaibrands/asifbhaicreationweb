'use client';
import { useActionState } from 'react';
import Link from 'next/link';
import { adminLoginAction } from '@/lib/auth/actions';
import { Field, Input } from '@/components/ui/form';
import { Alert, Spinner } from '@/components/ui/feedback';

export function AdminLoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(adminLoginAction, null);
  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="next" value={next ?? ''} />
      {state && !state.ok && <Alert tone="danger">{state.error}</Alert>}
      <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" autoComplete="username" required /></Field>
      <Field label="Password" htmlFor="password"><Input id="password" name="password" type="password" autoComplete="current-password" required /></Field>
      <button className="btn-primary w-full" disabled={pending}>{pending ? <Spinner /> : 'Sign in'}</button>
      <p className="text-center text-xs text-stone-500"><Link href="/forgot-password" className="underline">Forgot password?</Link></p>
    </form>
  );
}
