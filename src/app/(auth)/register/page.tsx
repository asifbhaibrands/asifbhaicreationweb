import Link from 'next/link';
import { buildMetadata } from '@/lib/seo';
import { AuthForm } from '../auth-form';

export const generateMetadata = () => buildMetadata({ title: 'Create an account', path: '/register', noindex: true });

export default function RegisterPage() {
  return (
    <>
      <h1 className="font-display text-4xl">Create an account</h1>
      <p className="mt-2 text-sm text-stone-600">Track orders, save addresses and keep your wishlist across devices.</p>
      <div className="mt-8">
        <AuthForm kind="register" footer={<p className="pt-2 text-sm">Already have an account? <Link href="/login" className="underline">Sign in</Link></p>} />
      </div>
    </>
  );
}
