import Link from 'next/link';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { requirePageStaff } from '@/lib/auth/guards';
import { PageHeader } from '@/components/admin/page-header';
import { Pagination } from '@/components/admin/pagination';
import { Badge, EmptyState } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/form';
import { getSettings } from '@/lib/settings';
import { formatDate, formatPrice } from '@/lib/format';

export const metadata = { title: 'Customers' };
const PAGE_SIZE = 25;

export default async function CustomersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePageStaff('manage_customers');
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = (sp.q ?? '').trim().replace(/[%,()*\\]/g, ' ').slice(0, 80);
  const sort = sp.sort === 'spent' ? 'total_spent' : sp.sort === 'orders' ? 'orders_count' : 'created_at';

  let query = createSupabaseAdmin().from('customer_overview').select('*', { count: 'exact' }).order(sort, { ascending: false });
  if (q) query = query.or(`email.ilike.%${q}%,full_name.ilike.%${q}%,phone.ilike.%${q}%`);
  if (sp.status === 'active' || sp.status === 'blocked') query = query.eq('status', sp.status);
  const [{ data, count }, settings] = await Promise.all([query.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1), getSettings()]);
  const rows = data ?? [];

  return (
    <>
      <PageHeader title="Customers" description="Everyone who has registered or placed an order." />
      <form method="get" className="admin-card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <Input name="q" defaultValue={sp.q} placeholder="Name, email or phone" className="lg:col-span-2" aria-label="Search customers" />
        <Select name="status" defaultValue={sp.status ?? ''} aria-label="Account status"><option value="">All accounts</option><option value="active">Active</option><option value="blocked">Blocked</option></Select>
        <Select name="sort" defaultValue={sp.sort ?? ''} aria-label="Sort"><option value="">Newest first</option><option value="spent">Highest spend</option><option value="orders">Most orders</option></Select>
        <div className="flex gap-2"><button className="btn-primary btn-sm flex-1">Search</button><Link href="/admin/customers" className="btn-ghost btn-sm">Reset</Link></div>
      </form>
      <div className="admin-card">
        {rows.length === 0 ? <EmptyState title="No customers found" /> : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px]">
                <thead><tr className="border-b border-stone-200"><th className="admin-th">Customer</th><th className="admin-th">Phone</th><th className="admin-th">Orders</th><th className="admin-th">Total spent</th><th className="admin-th">Joined</th><th className="admin-th">Status</th></tr></thead>
                <tbody>
                  {rows.map((c) => (
                    <tr key={c.id} className="border-b border-stone-100 last:border-0 hover:bg-stone-50">
                      <td className="admin-td"><Link href={`/admin/customers/${c.id}`} className="font-medium hover:underline">{c.full_name || '—'}</Link><div className="max-w-[240px] truncate text-xs text-stone-500">{c.email}</div></td>
                      <td className="admin-td">{c.phone || '—'}</td>
                      <td className="admin-td">{c.orders_count}</td>
                      <td className="admin-td whitespace-nowrap">{formatPrice(Number(c.total_spent), settings.store)}</td>
                      <td className="admin-td whitespace-nowrap">{formatDate(c.created_at)}</td>
                      <td className="admin-td"><Badge tone={c.status === 'blocked' ? 'danger' : 'success'}>{c.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/admin/customers" params={{ q: sp.q, status: sp.status, sort: sp.sort }} />
          </>
        )}
      </div>
    </>
  );
}
