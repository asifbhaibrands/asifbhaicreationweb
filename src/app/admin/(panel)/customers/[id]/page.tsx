import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { requirePageStaff } from '@/lib/auth/guards';
import { PageHeader, StatCard } from '@/components/admin/page-header';
import { Badge, orderStatusTone, paymentStatusTone } from '@/components/ui/feedback';
import { CustomerControls } from '@/components/admin/customers/customer-controls';
import { getSettings } from '@/lib/settings';
import { formatDate, formatDateTime, formatPrice } from '@/lib/format';

export const metadata = { title: 'Customer' };

export default async function CustomerDetail({ params }: { params: Promise<{ id: string }> }) {
  await requirePageStaff('manage_customers');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = createSupabaseAdmin();
  const [{ data: c }, { data: orders }, settings] = await Promise.all([
    db.from('customer_overview').select('*').eq('id', id).maybeSingle(),
    db.from('orders').select('id, order_number, total, status, payment_status, placed_at').eq('customer_id', id).order('placed_at', { ascending: false }).limit(50),
    getSettings(),
  ]);
  if (!c) notFound();
  const money = (n: number) => formatPrice(n, settings.store);

  return (
    <>
      <PageHeader title={c.full_name || c.email} description={c.email} actions={<Link href="/admin/customers" className="btn-ghost btn-sm">← All customers</Link>} />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Orders" value={c.orders_count} hint="Excluding cancelled" />
        <StatCard label="Total purchases" value={money(Number(c.total_spent))} />
        <StatCard label="Last order" value={<span className="text-xl">{c.last_order_at ? formatDate(c.last_order_at) : '—'}</span>} />
        <StatCard label="Account" value={<Badge tone={c.status === 'blocked' ? 'danger' : 'success'}>{c.status}</Badge>} hint={`Customer since ${formatDate(c.created_at)}`} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="admin-card p-4 text-sm sm:p-5">
            <h2 className="mb-3 font-sans text-sm font-medium uppercase tracking-wider2">Contact</h2>
            <dl className="grid gap-3 sm:grid-cols-2">
              <div><dt className="text-xs text-stone-500">Name</dt><dd>{c.full_name || '—'}</dd></div>
              <div><dt className="text-xs text-stone-500">Phone</dt><dd>{c.phone || '—'}</dd></div>
              <div className="sm:col-span-2"><dt className="text-xs text-stone-500">Email</dt><dd className="break-all">{c.email}</dd></div>
              <div><dt className="text-xs text-stone-500">Registered account</dt><dd>{c.user_id ? 'Yes' : 'Guest checkout only'}</dd></div>
            </dl>
          </section>
          <section className="admin-card">
            <h2 className="border-b border-stone-200 px-4 py-3 font-sans text-sm font-medium uppercase tracking-wider2">Order history</h2>
            {!orders?.length ? <p className="px-4 py-6 text-sm text-stone-500">No orders yet.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px]"><tbody>
                  {orders.map((o) => (
                    <tr key={o.id} className="border-b border-stone-100 last:border-0 hover:bg-stone-50">
                      <td className="admin-td"><Link href={`/admin/orders/${o.id}`} className="font-medium hover:underline">{o.order_number}</Link><div className="text-xs text-stone-500">{formatDateTime(o.placed_at)}</div></td>
                      <td className="admin-td whitespace-nowrap">{money(Number(o.total))}</td>
                      <td className="admin-td"><Badge tone={orderStatusTone(o.status)}>{o.status}</Badge></td>
                      <td className="admin-td"><Badge tone={paymentStatusTone(o.payment_status)}>{o.payment_status}</Badge></td>
                    </tr>
                  ))}
                </tbody></table>
              </div>
            )}
          </section>
        </div>
        <CustomerControls id={c.id} status={c.status} notes={c.notes ?? ''} />
      </div>
    </>
  );
}
