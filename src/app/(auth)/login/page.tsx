import Link from 'next/link';
import { buildMetadata } from '@/lib/seo';
import { safeNext } from '@/lib/safe-redirect';
import { AuthForm } from '../auth-form';
import { Alert } from '@/components/ui/feedback';

export const generateMetadata = () => buildMetadata({ title: 'Sign in', path: '/login', noindex: true });
type Props = { searchParams: Promise<{ next?: string; error?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const { next, error } = await searchParams;
  const n = safeNext(next, '/account');
  return (
    <>
      <h1 className="font-display text-4xl">Sign in</h1>
      <p className="mt-2 text-sm text-stone-600">Welcome back. Sign in to see your orders, saved addresses and wishlist.</p>
      {error === 'link_invalid' && <Alert tone="warning" className="mt-6">That link is invalid or has expired. Please sign in or request a new link.</Alert>}
      <div className="mt-8">
        <AuthForm kind="login" next={n} footer={
          <div className="flex justify-between pt-2 text-sm">
            <Link href="/forgot-password" className="underline">Forgot password?</Link>
            <Link href={`/register${n !== '/account' ? `?next=${encodeURIComponent(n)}` : ''}`} className="underline">Create an account</Link>
          </div>
        } />
      </div>
    </>
  );
}
