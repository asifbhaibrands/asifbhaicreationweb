import Link from 'next/link';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { requirePageStaff } from '@/lib/auth/guards';
import { PageHeader } from '@/components/admin/page-header';
import { Pagination } from '@/components/admin/pagination';
import { Badge, EmptyState, orderStatusTone, paymentStatusTone } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/form';
import { getSettings } from '@/lib/settings';
import { formatDateTime, formatPrice } from '@/lib/format';
import { ORDER_STATUSES, PAYMENT_STATUSES } from '@/lib/types';
import { addDays } from '@/lib/admin/analytics';

export const metadata = { title: 'Orders' };
const PAGE_SIZE = 20;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePageStaff(['view_orders', 'manage_orders']);
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = (sp.q ?? '').trim().replace(/[%,()*\\]/g, ' ').slice(0, 80);

  let query = createSupabaseAdmin().from('orders')
    .select('id, order_number, shipping_name, email, phone, total, status, payment_status, payment_method, placed_at', { count: 'exact' })
    .order('placed_at', { ascending: false });
  if (q) query = query.or(`order_number.ilike.%${q}%,email.ilike.%${q}%,phone.ilike.%${q}%,shipping_name.ilike.%${q}%`);
  if (sp.status && (ORDER_STATUSES as string[]).includes(sp.status)) query = query.eq('status', sp.status);
  if (sp.payment && (PAYMENT_STATUSES as string[]).includes(sp.payment)) query = query.eq('payment_status', sp.payment);
  if (sp.method === 'cod' || sp.method === 'online') query = query.eq('payment_method', sp.method);
  if (sp.from && DATE.test(sp.from)) query = query.gte('placed_at', `${sp.from}T00:00:00+05:00`);
  if (sp.to && DATE.test(sp.to)) query = query.lt('placed_at', `${addDays(sp.to, 1)}T00:00:00+05:00`);
  const [{ data, count }, settings] = await Promise.all([query.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1), getSettings()]);
  const orders = data ?? [];

  return (
    <>
      <PageHeader title="Orders" description="Search, filter and fulfil customer orders." />
      <form method="get" className="admin-card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
        <Input name="q" defaultValue={sp.q} placeholder="Order no., name, email, phone" className="lg:col-span-2" aria-label="Search orders" />
        <Select name="status" defaultValue={sp.status ?? ''} aria-label="Order status"><option value="">All statuses</option>{ORDER_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</Select>
        <Select name="payment" defaultValue={sp.payment ?? ''} aria-label="Payment status"><option value="">All payments</option>{PAYMENT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</Select>
        <Select name="method" defaultValue={sp.method ?? ''} aria-label="Payment method"><option value="">All methods</option><option value="cod">Cash on delivery</option><option value="online">Online</option></Select>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-1"><button className="btn-primary btn-sm flex-1">Filter</button><Link href="/admin/orders" className="btn-ghost btn-sm">Reset</Link></div>
        <label className="text-[11px] uppercase tracking-wider2 text-stone-500 lg:col-span-1">From<Input type="date" name="from" defaultValue={sp.from} className="mt-1" /></label>
        <label className="text-[11px] uppercase tracking-wider2 text-stone-500 lg:col-span-1">To<Input type="date" name="to" defaultValue={sp.to} className="mt-1" /></label>
      </form>

      <div className="admin-card">
        {orders.length === 0 ? <EmptyState title="No orders found" body="Try changing your filters." /> : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px]">
                <thead><tr className="border-b border-stone-200"><th className="admin-th">Order</th><th className="admin-th">Customer</th><th className="admin-th">Total</th><th className="admin-th">Status</th><th className="admin-th">Payment</th><th className="admin-th">Method</th></tr></thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.id} className="border-b border-stone-100 last:border-0 hover:bg-stone-50">
                      <td className="admin-td"><Link href={`/admin/orders/${o.id}`} className="font-medium hover:underline">{o.order_number}</Link><div className="text-xs text-stone-500">{formatDateTime(o.placed_at)}</div></td>
                      <td className="admin-td"><div>{o.shipping_name}</div><div className="max-w-[220px] truncate text-xs text-stone-500">{o.email}</div></td>
                      <td className="admin-td whitespace-nowrap">{formatPrice(Number(o.total), settings.store)}</td>
                      <td className="admin-td"><Badge tone={orderStatusTone(o.status)}>{o.status}</Badge></td>
                      <td className="admin-td"><Badge tone={paymentStatusTone(o.payment_status)}>{o.payment_status}</Badge></td>
                      <td className="admin-td text-xs uppercase text-stone-500">{o.payment_method}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/admin/orders" params={{ q: sp.q, status: sp.status, payment: sp.payment, method: sp.method, from: sp.from, to: sp.to }} />
          </>
        )}
      </div>
    </>
  );
}
