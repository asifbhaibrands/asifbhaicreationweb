import Link from 'next/link';
import { requirePageStaff } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { PageHeader } from '@/components/admin/page-header';
import { Pagination } from '@/components/admin/pagination';
import { EmptyState } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/form';
import { InventoryTable, type InvRow } from '@/components/admin/inventory/inventory-table';
import { formatDateTime } from '@/lib/format';

export const metadata = { title: 'Inventory' };
const PAGE_SIZE = 30;

export default async function InventoryPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePageStaff('manage_inventory');
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const filter = sp.filter === 'low' || sp.filter === 'out' ? sp.filter : 'all';
  const q = (sp.q ?? '').trim().toLowerCase().slice(0, 80);
  const db = createSupabaseAdmin();

  const [{ data }, { data: mv }] = await Promise.all([
    db.from('product_variants').select('id, sku, size, color, stock_quantity, low_stock_threshold, is_active, products!inner(id, name, status)').order('stock_quantity', { ascending: true }).limit(5000),
    db.from('inventory_movements').select('id, variant_id, delta, balance_after, reason, note, created_at, product_variants(sku, size, color, products(name))').order('created_at', { ascending: false }).limit(15),
  ]);
  type Raw = { id: string; sku: string; size: string | null; color: string | null; stock_quantity: number; low_stock_threshold: number; is_active: boolean; products: { id: string; name: string; status: string } };
  let rows: InvRow[] = ((data ?? []) as unknown as Raw[]).map((v) => ({ id: v.id, sku: v.sku, size: v.size, color: v.color, stock: v.stock_quantity, threshold: v.low_stock_threshold, active: v.is_active, productId: v.products.id, productName: v.products.name, productStatus: v.products.status }));
  const counts = { all: rows.length, out: rows.filter((r) => r.stock === 0).length, low: rows.filter((r) => r.stock > 0 && r.stock <= r.threshold).length };
  if (filter === 'out') rows = rows.filter((r) => r.stock === 0);
  if (filter === 'low') rows = rows.filter((r) => r.stock > 0 && r.stock <= r.threshold);
  if (q) rows = rows.filter((r) => `${r.productName} ${r.sku} ${r.size ?? ''} ${r.color ?? ''}`.toLowerCase().includes(q));
  const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  type M = { id: string; delta: number; balance_after: number; reason: string; note: string | null; created_at: string; product_variants: { sku: string; size: string | null; color: string | null; products: { name: string } | null } | null };
  const movements = (mv ?? []) as unknown as M[];
  const tabs = [['all', `All (${counts.all})`], ['low', `Low (${counts.low})`], ['out', `Out of stock (${counts.out})`]] as const;

  return (
    <>
      <PageHeader title="Inventory" description="Stock per variant. Every change is logged as a movement." />
      <div className="mb-4 flex flex-wrap gap-1.5" role="group" aria-label="Stock filter">
        {tabs.map(([k, l]) => (
          <Link key={k} href={`/admin/inventory?${new URLSearchParams({ ...(k !== 'all' ? { filter: k } : {}), ...(sp.q ? { q: sp.q } : {}) })}`} aria-current={filter === k ? 'true' : undefined}
            className={`btn btn-sm ${filter === k ? 'border-ink bg-ink text-paper' : 'border-stone-300 hover:border-ink'}`}>{l}</Link>
        ))}
      </div>
      <form method="get" className="admin-card mb-4 flex gap-2 p-4">
        {filter !== 'all' && <input type="hidden" name="filter" value={filter} />}
        <Input name="q" defaultValue={sp.q} placeholder="Search product, SKU, size or colour" aria-label="Search inventory" />
        <button className="btn-primary btn-sm">Search</button>
      </form>
      <div className="admin-card">
        {pageRows.length === 0 ? <EmptyState title="No variants found" body={filter === 'all' && !q ? 'Add products with variants to manage stock here.' : 'Nothing matches this filter.'} /> : (
          <>
            <InventoryTable rows={pageRows} canEdit />
            <Pagination page={page} pageSize={PAGE_SIZE} total={rows.length} basePath="/admin/inventory" params={{ filter: filter === 'all' ? undefined : filter, q: sp.q }} />
          </>
        )}
      </div>

      <section className="admin-card mt-6">
        <h2 className="border-b border-stone-200 px-4 py-3 font-sans text-sm font-medium uppercase tracking-wider2">Recent movements</h2>
        {movements.length === 0 ? <p className="px-4 py-6 text-sm text-stone-500">No stock movements yet.</p> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-sm"><tbody>
            {movements.map((m) => (
              <tr key={m.id} className="border-b border-stone-100 last:border-0">
                <td className="admin-td"><span className="font-medium">{m.product_variants?.products?.name ?? 'Deleted variant'}</span><div className="text-xs text-stone-500">{[m.product_variants?.size, m.product_variants?.color].filter(Boolean).join(' / ')} {m.product_variants?.sku}</div></td>
                <td className={`admin-td font-medium ${m.delta < 0 ? 'text-danger' : 'text-success'}`}>{m.delta > 0 ? `+${m.delta}` : m.delta}</td>
                <td className="admin-td">→ {m.balance_after}</td>
                <td className="admin-td capitalize">{m.reason.replace('_', ' ')}{m.note && <div className="text-xs normal-case text-stone-500">{m.note}</div>}</td>
                <td className="admin-td whitespace-nowrap text-xs text-stone-500">{formatDateTime(m.created_at)}</td>
              </tr>
            ))}
          </tbody></table></div>
        )}
      </section>
    </>
  );
}
