import Link from 'next/link';
import { requirePageStaff } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { PageHeader } from '@/components/admin/page-header';
import { CouponsManager, type CouponRow } from '@/components/admin/coupons/coupons-manager';
import { getSettings } from '@/lib/settings';
import { formatDateTime, formatPrice } from '@/lib/format';

export const metadata = { title: 'Coupons' };

export default async function CouponsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePageStaff('manage_coupons');
  const sp = await searchParams;
  const db = createSupabaseAdmin();
  const usageId = sp.usage && /^[0-9a-f-]{36}$/i.test(sp.usage) ? sp.usage : null;
  const [{ data }, settings, usage] = await Promise.all([
    db.from('coupons').select('*').order('created_at', { ascending: false }),
    getSettings(),
    usageId ? db.from('coupon_usages').select('id, email, discount_amount, created_at, order_id, orders(order_number)').eq('coupon_id', usageId).order('created_at', { ascending: false }).limit(100).then((r) => r.data ?? []) : Promise.resolve([]),
  ]);
  const coupons = (data ?? []) as CouponRow[];
  const current = coupons.find((c) => c.id === usageId);
  type U = { id: string; email: string; discount_amount: number; created_at: string; order_id: string; orders: { order_number: string } | null };

  return (
    <>
      <PageHeader title="Coupons" description="Codes are validated on the server at checkout. Used coupons are deactivated rather than deleted." />
      <CouponsManager coupons={coupons} store={settings.store} />
      {current && (
        <section className="admin-card mt-6">
          <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
            <h2 className="font-sans text-sm font-medium uppercase tracking-wider2">Usage of {current.code}</h2>
            <Link href="/admin/coupons" className="text-xs underline">Close</Link>
          </div>
          {usage.length === 0 ? <p className="px-4 py-6 text-sm text-stone-500">No current redemptions (usage of cancelled orders is released).</p> : (
            <div className="overflow-x-auto"><table className="w-full min-w-[480px] text-sm"><tbody>
              {(usage as unknown as U[]).map((u) => (
                <tr key={u.id} className="border-b border-stone-100 last:border-0">
                  <td className="admin-td"><Link href={`/admin/orders/${u.order_id}`} className="font-medium hover:underline">{u.orders?.order_number ?? 'Order'}</Link></td>
                  <td className="admin-td break-all">{u.email}</td>
                  <td className="admin-td">−{formatPrice(Number(u.discount_amount), settings.store)}</td>
                  <td className="admin-td whitespace-nowrap text-xs text-stone-500">{formatDateTime(u.created_at)}</td>
                </tr>
              ))}
            </tbody></table></div>
          )}
        </section>
      )}
    </>
  );
}
