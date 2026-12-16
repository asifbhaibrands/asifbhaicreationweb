import Link from 'next/link';
import { requirePageStaff } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { getSettings } from '@/lib/settings';
import { PageHeader } from '@/components/admin/page-header';
import { Pagination } from '@/components/admin/pagination';
import { EmptyState } from '@/components/ui/feedback';
import { ProductsTable, type ProductRow } from '@/components/admin/products/products-table';

export const metadata = { title: 'Products' };
const PAGE_SIZE = 20;

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePageStaff('manage_products');
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = (sp.q ?? '').trim().slice(0, 100);
  const status = ['draft', 'published', 'archived'].includes(sp.status ?? '') ? sp.status : undefined;
  const category = /^[0-9a-f-]{36}$/.test(sp.category ?? '') ? sp.category : undefined;

  const db = createSupabaseAdmin();
  let query = db
    .from('products')
    .select('id, name, slug, base_price, sale_price, status, is_new_arrival, is_best_seller, is_featured, category_id, categories(name), product_images(url, alt_text, sort_order), product_variants(stock_quantity, low_stock_threshold, is_active)', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) query = query.ilike('name', `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
  if (status) query = query.eq('status', status);
  if (category) query = query.eq('category_id', category);

  const [{ data, count }, { data: categories }, settings] = await Promise.all([
    query,
    db.from('categories').select('id, name').order('name'),
    getSettings(),
  ]);

  const rows: ProductRow[] = (data ?? []).map((p) => {
    const imgs = [...((p.product_images as { url: string; alt_text: string | null; sort_order: number }[]) ?? [])].sort((a, b) => a.sort_order - b.sort_order);
    const vars = (p.product_variants as { stock_quantity: number; low_stock_threshold: number; is_active: boolean }[]) ?? [];
    const cat = p.categories as unknown as { name: string } | { name: string }[] | null;
    return {
      id: p.id, name: p.name, status: p.status, base_price: Number(p.base_price), sale_price: p.sale_price == null ? null : Number(p.sale_price),
      image: imgs[0]?.url ?? null, alt: imgs[0]?.alt_text ?? p.name,
      category: Array.isArray(cat) ? cat[0]?.name ?? null : cat?.name ?? null,
      stock: vars.filter((v) => v.is_active).reduce((s, v) => s + v.stock_quantity, 0),
      variantCount: vars.length,
      lowStock: vars.some((v) => v.is_active && v.stock_quantity <= v.low_stock_threshold),
      flags: [p.is_new_arrival && 'New', p.is_best_seller && 'Best seller', p.is_featured && 'Featured'].filter(Boolean) as string[],
    };
  });

  const params = { q: q || undefined, status, category };
  return (
    <>
      <PageHeader title="Products" description="Create and manage everything in your catalogue." actions={<Link href="/admin/products/new" className="btn-primary">Add product</Link>} />
      <form className="mb-4 grid gap-2 sm:grid-cols-[1fr_160px_200px_auto]" role="search">
        <input name="q" defaultValue={q} placeholder="Search products…" className="field-input" aria-label="Search products" />
        <select name="status" defaultValue={status ?? ''} className="field-input" aria-label="Filter by status">
          <option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option><option value="archived">Archived</option>
        </select>
        <select name="category" defaultValue={category ?? ''} className="field-input" aria-label="Filter by category">
          <option value="">All categories</option>
          {(categories ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <button className="btn-outline">Filter</button>
      </form>
      <div className="admin-card overflow-hidden">
        {rows.length ? <ProductsTable rows={rows} store={settings.store} /> : <EmptyState title="No products found" body={q || status || category ? 'Try changing your filters.' : 'Add your first product to start selling.'} action={<Link href="/admin/products/new" className="btn-primary">Add product</Link>} />}
        <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/admin/products" params={params} />
      </div>
    </>
  );
}
