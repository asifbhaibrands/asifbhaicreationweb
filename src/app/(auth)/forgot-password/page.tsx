import Link from 'next/link';
import { buildMetadata } from '@/lib/seo';
import { AuthForm } from '../auth-form';

export const generateMetadata = () => buildMetadata({ title: 'Forgot password', path: '/forgot-password', noindex: true });

export default function ForgotPage() {
  return (
    <>
      <h1 className="font-display text-4xl">Forgot password</h1>
      <p className="mt-2 text-sm text-stone-600">Enter your email and we will send you a link to choose a new password.</p>
      <div className="mt-8"><AuthForm kind="forgot" footer={<p className="pt-2 text-sm"><Link href="/login" className="underline">Back to sign in</Link></p>} /></div>
    </>
  );
}
