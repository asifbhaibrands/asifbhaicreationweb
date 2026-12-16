'use client';
import { useState, useTransition } from 'react';
import { Field, Input } from '@/components/ui/form';
import { Alert, Spinner } from '@/components/ui/feedback';
import { updateProfileAction } from './actions';

export function ProfileForm({ email, fullName, phone }: { email: string; fullName: string; phone: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [fe, setFe] = useState<Record<string, string[]>>({});
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => {
      const r = await updateProfileAction({ full_name: fd.get('full_name'), phone: fd.get('phone') });
      setFe(!r.ok ? r.fieldErrors ?? {} : {});
      setMsg({ ok: r.ok, text: r.ok ? r.message ?? 'Saved.' : r.error });
    });
  }
  return (
    <form onSubmit={submit} className="max-w-lg space-y-4" noValidate>
      <Field label="Email" htmlFor="p_email" hint="Your sign-in email cannot be changed here."><Input id="p_email" value={email} disabled readOnly /></Field>
      <Field label="Full name" htmlFor="full_name" error={fe.full_name} required><Input id="full_name" name="full_name" defaultValue={fullName} autoComplete="name" required /></Field>
      <Field label="Phone" htmlFor="phone" error={fe.phone}><Input id="phone" name="phone" type="tel" defaultValue={phone} autoComplete="tel" /></Field>
      {msg && <Alert tone={msg.ok ? 'success' : 'danger'}>{msg.text}</Alert>}
      <button className="btn-primary" disabled={pending}>{pending ? <Spinner /> : 'Save changes'}</button>
    </form>
  );
}
