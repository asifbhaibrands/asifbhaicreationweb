import { requirePageUser } from '@/lib/auth/guards';
import { buildMetadata } from '@/lib/seo';
import { signOutAction } from '@/lib/auth/actions';
import { AccountNav } from './account-nav';

export const dynamic = 'force-dynamic';
export const generateMetadata = () => buildMetadata({ title: 'My account', path: '/account', noindex: true });

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requirePageUser('/account');
  return (
    <div className="container-page py-10 sm:py-14">
      <p className="eyebrow">My account</p>
      <h1 className="mt-2 font-display text-4xl sm:text-5xl">Hello{ctx.fullName ? `, ${ctx.fullName.split(' ')[0]}` : ''}</h1>
      <div className="mt-8 grid gap-8 lg:grid-cols-[220px_1fr] lg:gap-14">
        <aside>
          <AccountNav />
          <form action={signOutAction.bind(null, '/')} className="mt-4 border-t border-stone-200 pt-4">
            <button className="text-[12px] uppercase tracking-wider2 underline">Sign out</button>
          </form>
        </aside>
        <div>{children}</div>
      </div>
    </div>
  );
}
