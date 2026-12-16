import Link from 'next/link';
import { buildMetadata } from '@/lib/seo';
import { getAuth } from '@/lib/auth/guards';
import { AuthForm } from '../auth-form';

export const dynamic = 'force-dynamic';
export const generateMetadata = () => buildMetadata({ title: 'Choose a new password', path: '/reset-password', noindex: true });

/** Reached after /auth/callback or /auth/confirm (recovery or staff invite) has established a session. */
export default async function ResetPage() {
  const ctx = await getAuth();
  if (!ctx || ctx.isAnonymous) {
    return (
      <>
        <h1 className="font-display text-4xl">Link expired</h1>
        <p className="mt-3 text-sm text-stone-600">This password link is invalid or has expired.</p>
        <Link href="/forgot-password" className="btn-primary mt-8">Request a new link</Link>
      </>
    );
  }
  return (
    <>
      <h1 className="font-display text-4xl">Choose a password</h1>
      <p className="mt-2 text-sm text-stone-600">Set a new password for {ctx.email}.</p>
      <div className="mt-8"><AuthForm kind="reset" /></div>
    </>
  );
}
