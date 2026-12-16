'use client';
import { useActionState, type ReactNode } from 'react';
import { Alert, Spinner } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/form';
import { loginAction, registerAction, forgotPasswordAction, resetPasswordAction, type AuthState } from './actions';

type Kind = 'login' | 'register' | 'forgot' | 'reset';
const ACTIONS = { login: loginAction, register: registerAction, forgot: forgotPasswordAction, reset: resetPasswordAction };
const LABEL = { login: 'Sign in', register: 'Create account', forgot: 'Send reset link', reset: 'Update password' };

export function AuthForm({ kind, next, footer }: { kind: Kind; next?: string; footer?: ReactNode }) {
  const [state, action, pending] = useActionState<AuthState | null, FormData>(ACTIONS[kind], null);
  const fe = state?.fieldErrors ?? {};
  if (state?.ok) return <Alert tone="success">{state.message}</Alert>;
  return (
    <form action={action} className="space-y-4" noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      {kind === 'register' && <Field label="Full name" htmlFor="full_name" error={fe.full_name} required><Input id="full_name" name="full_name" autoComplete="name" required /></Field>}
      {kind !== 'reset' && <Field label="Email" htmlFor="email" error={fe.email} required><Input id="email" name="email" type="email" autoComplete="email" required /></Field>}
      {kind === 'register' && <Field label="Phone (optional)" htmlFor="phone" error={fe.phone}><Input id="phone" name="phone" type="tel" autoComplete="tel" placeholder="+92 300 0000000" /></Field>}
      {kind !== 'forgot' && (
        <Field label={kind === 'reset' ? 'New password' : 'Password'} htmlFor="password" error={fe.password} hint={kind !== 'login' ? 'At least 8 characters, with a letter and a number.' : undefined} required>
          <Input id="password" name="password" type="password" autoComplete={kind === 'login' ? 'current-password' : 'new-password'} required />
        </Field>
      )}
      {(kind === 'register' || kind === 'reset') && <Field label="Confirm password" htmlFor="confirm" error={fe.confirm} required><Input id="confirm" name="confirm" type="password" autoComplete="new-password" required /></Field>}
      {state?.error && <Alert tone="danger">{state.error}</Alert>}
      <button className="btn-primary w-full" disabled={pending}>{pending ? <Spinner /> : LABEL[kind]}</button>
      {footer}
    </form>
  );
}
