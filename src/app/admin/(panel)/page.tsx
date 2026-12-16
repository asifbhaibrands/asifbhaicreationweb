import Link from 'next/link';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { requirePageStaff, hasPermission } from '@/lib/auth/guards';
import { PageHeader, StatCard } from '@/components/admin/page-header';
import { RangeFilter } from '@/components/admin/dashboard/range-filter';
import { Badge, orderStatusTone, paymentStatusTone, EmptyState } from '@/components/ui/feedback';
import { getOverview, getStockAlerts, resolveRange } from '@/lib/admin/analytics';
import { getSettings } from '@/lib/settings';
import { formatDateTime, formatPrice } from '@/lib/format';

export const metadata = { title: 'Dashboard' };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePageStaff('view_dashboard');
  const range = resolveRange(await searchParams);
  const db = createSupabaseAdmin();
  const canOrders = hasPermission(ctx, 'view_orders') || hasPermission(ctx, 'manage_orders');
  const canCustomers = hasPermission(ctx, 'manage_customers');
  const canInventory = hasPermission(ctx, 'manage_inventory');

  const [ov, settings, recentOrders, recentCustomers, alerts] = await Promise.all([
    getOverview(range),
    getSettings(),
    canOrders ? db.from('orders').select('id, order_number, shipping_name, total, status, payment_status, placed_at').order('placed_at', { ascending: false }).limit(8).then((r) => r.data ?? []) : Promise.resolve([]),
    canCustomers ? db.from('customers').select('id, full_name, email, created_at').order('created_at', { ascending: false }).limit(6).then((r) => r.data ?? []) : Promise.resolve([]),
    getStockAlerts('both', 8),
  ]);
  const money = (n: number) => formatPrice(n, settings.store);

  return (
    <>
      <PageHeader title="Dashboard" description={`${range.label} · ${ctx.fullName ? `welcome back, ${ctx.fullName.split(' ')[0]}` : 'business overview'}`} />
      <RangeFilter basePath="/admin" range={range} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Revenue" value={money(Number(ov.revenue))} hint={`Paid orders. Booked sales: ${money(Number(ov.booked_sales))}`} />
        <StatCard label="Orders" value={ov.orders} hint="Placed in this period" />
        <StatCard label="Customers" value={ov.total_customers} hint={`${ov.new_customers} new in this period`} />
        <StatCard label="Products" value={ov.total_products} hint="Draft + published" />
        <StatCard label="Pending orders" value={ov.pending_orders} tone={ov.pending_orders ? 'warning' : undefined} />
        <StatCard label="Completed" value={ov.completed_orders} hint="Delivered" />
        <StatCard label="Cancelled" value={ov.cancelled_orders} />
        <StatCard label="Stock alerts" value={`${ov.low_stock_variants} low · ${ov.out_of_stock_variants} out`} tone={ov.out_of_stock_variants ? 'danger' : ov.low_stock_variants ? 'warning' : undefined} hint="Across published variants (live)" />
      </div>
      <p className="mt-3 text-xs text-stone-500">
        <strong>Revenue</strong> = orders whose payment is marked paid (cash on delivery is counted once delivered). <strong>Booked sales</strong> = every non-cancelled order, paid or not.
      </p>

      <div className="mt-8 grid gap-6 xl:grid-cols-3">
        {canOrders && (
          <section className="admin-card xl:col-span-2">
            <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
              <h2 className="font-sans text-sm font-medium uppercase tracking-wider2">Recent orders</h2>
              <Link href="/admin/orders" className="text-xs underline">View all</Link>
            </div>
            {recentOrders.length === 0 ? <EmptyState title="No orders yet" body="Orders will appear here as soon as customers check out." /> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px]">
                  <thead><tr className="border-b border-stone-100"><th className="admin-th">Order</th><th className="admin-th">Customer</th><th className="admin-th">Total</th><th className="admin-th">Status</th><th className="admin-th">Payment</th></tr></thead>
                  <tbody>
                    {recentOrders.map((o) => (
                      <tr key={o.id} className="border-b border-stone-100 last:border-0 hover:bg-stone-50">
                        <td className="admin-td"><Link href={`/admin/orders/${o.id}`} className="font-medium underline-offset-2 hover:underline">{o.order_number}</Link><div className="text-xs text-stone-500">{formatDateTime(o.placed_at)}</div></td>
                        <td className="admin-td">{o.shipping_name}</td>
                        <td className="admin-td whitespace-nowrap">{money(Number(o.total))}</td>
                        <td className="admin-td"><Badge tone={orderStatusTone(o.status)}>{o.status}</Badge></td>
                        <td className="admin-td"><Badge tone={paymentStatusTone(o.payment_status)}>{o.payment_status}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        <div className="space-y-6">
          <section className="admin-card">
            <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
              <h2 className="font-sans text-sm font-medium uppercase tracking-wider2">Low stock</h2>
              {canInventory && <Link href="/admin/inventory?filter=low" className="text-xs underline">Inventory</Link>}
            </div>
            {alerts.length === 0 ? <p className="px-4 py-6 text-sm text-stone-500">All published variants are comfortably in stock.</p> : (
              <ul className="divide-y divide-stone-100">
                {alerts.map((v) => (
                  <li key={v.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{v.product.name}</p>
                      <p className="truncate text-xs text-stone-500">{[v.size, v.color].filter(Boolean).join(' / ') || 'Default'} · {v.sku}</p>
                    </div>
                    <Badge tone={v.stock_quantity === 0 ? 'danger' : 'warning'}>{v.stock_quantity === 0 ? 'Out of stock' : `${v.stock_quantity} left`}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {canCustomers && (
            <section className="admin-card">
              <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
                <h2 className="font-sans text-sm font-medium uppercase tracking-wider2">Recent customers</h2>
                <Link href="/admin/customers" className="text-xs underline">View all</Link>
              </div>
              {recentCustomers.length === 0 ? <p className="px-4 py-6 text-sm text-stone-500">No customers yet.</p> : (
                <ul className="divide-y divide-stone-100">
                  {recentCustomers.map((c) => (
                    <li key={c.id} className="px-4 py-3 text-sm">
                      <Link href={`/admin/customers/${c.id}`} className="font-medium hover:underline">{c.full_name || c.email}</Link>
                      <p className="truncate text-xs text-stone-500">{c.email} · joined {formatDateTime(c.created_at)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      </div>
    </>
  );
}
