import Link from 'next/link';
import { requirePageStaff } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { PageHeader } from '@/components/admin/page-header';
import { Badge, EmptyState } from '@/components/ui/feedback';
import { SmartImage } from '@/components/ui/smart-image';
import { CollectionForm, type CollectionFormData } from '@/components/admin/collections/collection-form';

export const metadata = { title: 'Collections' };

export default async function CollectionsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePageStaff('manage_categories');
  const sp = await searchParams;
  const db = createSupabaseAdmin();
  const [{ data: cols }, { data: links }, { data: products }] = await Promise.all([
    db.from('collections').select('*').order('sort_order').order('name'),
    db.from('product_collections').select('collection_id, product_id'),
    db.from('products').select('id, name, status').order('name').limit(2000),
  ]);
  const list = cols ?? [];
  const countBy = new Map<string, number>();
  (links ?? []).forEach((l) => countBy.set(l.collection_id as string, (countBy.get(l.collection_id as string) ?? 0) + 1));

  const editId = sp.edit;
  const editing = editId && editId !== 'new' ? list.find((c) => c.id === editId) : undefined;
  const initial: CollectionFormData | null = editing ? {
    id: editing.id, name: editing.name, slug: editing.slug, description: editing.description ?? '',
    banner: editing.banner_url ? [{ url: editing.banner_url, public_id: editing.banner_public_id, alt_text: editing.banner_alt }] : [],
    seo_title: editing.seo_title ?? '', seo_description: editing.seo_description ?? '', keywords: ((editing.keywords as string[]) ?? []).join(', '),
    sort_order: editing.sort_order, is_featured: editing.is_featured, is_visible: editing.is_visible,
    product_ids: (links ?? []).filter((l) => l.collection_id === editing.id).map((l) => l.product_id as string),
  } : null;
  const showForm = editId === 'new' || !!editing;

  return (
    <>
      <PageHeader title="Collections" description="Curated groups of products with their own banner and page." actions={!showForm ? <Link href="/admin/collections?edit=new" className="btn-primary">Add collection</Link> : undefined} />
      {showForm && <CollectionForm key={editing?.id ?? 'new'} initial={initial} products={(products ?? []).map((p) => ({ id: p.id, name: p.name, status: p.status }))} />}
      <div className="admin-card overflow-hidden">
        {list.length === 0 ? <EmptyState title="No collections yet" body="Create a collection such as Eid Edit or Bridal 2026." action={<Link href="/admin/collections?edit=new" className="btn-primary">Add collection</Link>} /> : (
          <ul className="divide-y divide-stone-100">
            {list.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 p-4">
                <span className="relative h-12 w-20 shrink-0 overflow-hidden bg-stone-100"><SmartImage src={c.banner_url} alt={c.banner_alt ?? c.name} fill sizes="80px" className="object-cover" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{c.name}</p>
                  <p className="truncate text-xs text-stone-500">/{c.slug} · {countBy.get(c.id) ?? 0} products</p>
                </div>
                {c.is_featured && <Badge tone="dark">Featured</Badge>}
                {!c.is_visible && <Badge tone="warning">Hidden</Badge>}
                <Link href={`/admin/collections?edit=${c.id}`} className="btn-outline btn-sm">Edit</Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
