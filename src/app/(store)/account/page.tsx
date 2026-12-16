import Link from 'next/link';
import { requirePageUser } from '@/lib/auth/guards';
import { createSupabaseServer } from '@/lib/supabase/server';
import { ProfileForm } from './profile-form';

export default async function AccountPage() {
  const ctx = await requirePageUser('/account');
  const sb = await createSupabaseServer();
  const { data: profile } = await sb.from('profiles').select('full_name,phone').eq('id', ctx.userId).maybeSingle();
  return (
    <div className="space-y-12">
      <section aria-labelledby="prof-h">
        <h2 id="prof-h" className="mb-6 font-display text-2xl">Profile</h2>
        <ProfileForm email={ctx.email ?? ''} fullName={profile?.full_name ?? ctx.fullName ?? ''} phone={profile?.phone ?? ''} />
      </section>
      <section className="grid gap-3 sm:grid-cols-2">
        <Link href="/account/orders" className="border border-stone-200 p-6 hover:border-ink"><p className="font-display text-xl">Order history</p><p className="mt-1 text-sm text-stone-500">View, track or cancel your orders.</p></Link>
        <Link href="/account/addresses" className="border border-stone-200 p-6 hover:border-ink"><p className="font-display text-xl">Saved addresses</p><p className="mt-1 text-sm text-stone-500">Faster checkout next time.</p></Link>
      </section>
    </div>
  );
}
