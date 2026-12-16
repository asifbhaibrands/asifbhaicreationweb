import Image from 'next/image';
import { redirect } from 'next/navigation';
import { getAuth, isStaffLike } from '@/lib/auth/guards';
import { AdminLoginForm } from './login-form';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sign in' };

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const ctx = await getAuth();
  const { next } = await searchParams;
  if (isStaffLike(ctx)) redirect('/admin');
  return (
    <div className="flex min-h-dvh items-center justify-center bg-paper px-4 py-10">
      <div className="w-full max-w-sm">
        <Image src="/brand/logo-565.png" alt="Asif Bhai Creation" width={565} height={295} className="mx-auto mb-8 h-24 w-auto" priority />
        <div className="admin-card p-6 sm:p-8">
          <h1 className="font-display text-2xl">Staff sign in</h1>
          <p className="mt-1 text-sm text-stone-500">Owner and staff accounts only.</p>
          <AdminLoginForm next={next} />
        </div>
      </div>
    </div>
  );
}
