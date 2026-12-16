import Link from 'next/link';
import { requirePageStaff } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { PageHeader } from '@/components/admin/page-header';
import { Badge, EmptyState } from '@/components/ui/feedback';
import { SmartImage } from '@/components/ui/smart-image';
import { CategoryForm, type CategoryFormData } from '@/components/admin/categories/category-form';

export const metadata = { title: 'Categories' };

export default async function CategoriesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePageStaff('manage_categories');
  const sp = await searchParams;
  const db = createSupabaseAdmin();
  const [{ data: cats }, { data: counts }] = await Promise.all([
    db.from('categories').select('*').order('sort_order').order('name'),
    db.from('products').select('category_id'),
  ]);
  const list = cats ?? [];
  const countBy = new Map<string, number>();
  (counts ?? []).forEach((r) => r.category_id && countBy.set(r.category_id as string, (countBy.get(r.category_id as string) ?? 0) + 1));
  const nameOf = new Map(list.map((c) => [c.id as string, c.name as string]));

  const editId = sp.edit;
  const editing = editId && editId !== 'new' ? list.find((c) => c.id === editId) : undefined;
  let initial: CategoryFormData | null = null;
  if (editing) {
    initial = {
      id: editing.id, name: editing.name, slug: editing.slug, parent_id: editing.parent_id, description: editing.description ?? '',
      image: editing.image_url ? [{ url: editing.image_url, public_id: editing.image_public_id, alt_text: editing.image_alt }] : [],
      seo_title: editing.seo_title ?? '', seo_description: editing.seo_description ?? '', keywords: ((editing.keywords as string[]) ?? []).join(', '),
      sort_order: editing.sort_order, is_visible: editing.is_visible,
    };
  }
  const showForm = editId === 'new' || !!editing;

  return (
    <>
      <PageHeader title="Categories" description="Organise the shop into categories. Hidden categories stay out of the storefront." actions={!showForm ? <Link href="/admin/categories?edit=new" className="btn-primary">Add category</Link> : undefined} />
      {showForm && <CategoryForm key={editing?.id ?? 'new'} initial={initial} parents={list.map((c) => ({ id: c.id, name: c.name }))} />}
      <div className="admin-card overflow-hidden">
        {list.length === 0 ? <EmptyState title="No categories yet" body="Create your first category, for example Kurtas or Bridal." action={<Link href="/admin/categories?edit=new" className="btn-primary">Add category</Link>} /> : (
          <ul className="divide-y divide-stone-100">
            {list.map((c) => (
              <li key={c.id} className="flex items-center gap-3 p-4">
                <span className="relative h-14 w-12 shrink-0 overflow-hidden bg-stone-100"><SmartImage src={c.image_url} alt={c.image_alt ?? c.name} fill sizes="48px" className="object-cover" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{c.name}</p>
                  <p className="truncate text-xs text-stone-500">/{c.slug}{c.parent_id ? ` · under ${nameOf.get(c.parent_id) ?? '—'}` : ''} · {countBy.get(c.id) ?? 0} products</p>
                </div>
                {!c.is_visible && <Badge tone="warning">Hidden</Badge>}
                <Link href={`/admin/categories?edit=${c.id}`} className="btn-outline btn-sm">Edit</Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
