'use client';
import { useState } from 'react';

export function NewsletterForm({ source = 'footer', buttonLabel = 'Subscribe', tone = 'light' }: { source?: string; buttonLabel?: string; tone?: 'light' | 'dark' }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<{ type: 'idle' | 'loading' | 'ok' | 'error'; msg?: string }>({ type: 'idle' });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState({ type: 'loading' });
    try {
      const r = await fetch('/api/newsletter', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, source }) });
      const j = await r.json();
      if (j.ok) { setState({ type: 'ok', msg: 'Thank you - you are subscribed.' }); setEmail(''); }
      else setState({ type: 'error', msg: j.error ?? 'Something went wrong.' });
    } catch { setState({ type: 'error', msg: 'Something went wrong. Please try again.' }); }
  }
  const dark = tone === 'dark';
  return (
    <form onSubmit={submit} className="w-full max-w-md" noValidate>
      <div className={`flex border-b ${dark ? 'border-paper/60' : 'border-ink'}`}>
        <label htmlFor={`nl-${source}`} className="sr-only">Email address</label>
        <input id={`nl-${source}`} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your email address" autoComplete="email"
          className={`min-w-0 flex-1 bg-transparent py-3 text-sm outline-none ${dark ? 'placeholder:text-paper/50' : 'placeholder:text-stone-400'}`} />
        <button disabled={state.type === 'loading'} className="px-2 text-[12px] uppercase tracking-wider2 hover:opacity-60 disabled:opacity-40">{state.type === 'loading' ? '…' : buttonLabel}</button>
      </div>
      <p className={`mt-2 min-h-5 text-xs ${state.type === 'error' ? 'text-danger' : dark ? 'text-paper/70' : 'text-stone-500'}`} role="status">{state.msg}</p>
    </form>
  );
}
