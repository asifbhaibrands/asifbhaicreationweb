import { requirePageUser } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { getSettings } from '@/lib/settings';
import { AddressManager, type AddressRow } from './address-manager';

export default async function AddressesPage() {
  const ctx = await requirePageUser('/account/addresses');
  const [s, { data }] = await Promise.all([
    getSettings(),
    createSupabaseAdmin().from('addresses').select('id,label,full_name,phone,address_line,city,province,postal_code,country,is_default').eq('user_id', ctx.userId).order('is_default', { ascending: false }).order('created_at'),
  ]);
  return (
    <section aria-labelledby="addr-h">
      <h2 id="addr-h" className="mb-6 font-display text-2xl">Saved addresses</h2>
      <AddressManager addresses={(data ?? []) as AddressRow[]} defaultCountry={s.address.country || 'Pakistan'} />
    </section>
  );
}
