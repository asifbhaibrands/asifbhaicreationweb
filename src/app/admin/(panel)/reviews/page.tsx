import Link from 'next/link';
import { requirePageStaff } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { PageHeader } from '@/components/admin/page-header';
import { Pagination } from '@/components/admin/pagination';
import { Badge, EmptyState } from '@/components/ui/feedback';
import { ReviewActions } from '@/components/admin/reviews/review-actions';
import { formatDateTime } from '@/lib/format';

export const metadata = { title: 'Reviews' };
const PAGE_SIZE = 20;
const TABS = [['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected']] as const;

export default async function ReviewsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePageStaff('manage_products');
  const sp = await searchParams;
  const status = TABS.find(([k]) => k === sp.status)?.[0] ?? 'pending';
  const page = Math.max(1, Number(sp.page) || 1);
  const { data, count } = await createSupabaseAdmin().from('reviews')
    .select('id, author_name, rating, title, body, status, is_verified_purchase, created_at, products(id, name)', { count: 'exact' })
    .eq('status', status).order('created_at', { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  type R = { id: string; author_name: string; rating: number; title: string | null; body: string | null; status: string; is_verified_purchase: boolean; created_at: string; products: { id: string; name: string } | null };
  const reviews = (data ?? []) as unknown as R[];

  return (
    <>
      <PageHeader title="Reviews" description="Approve reviews before they appear on product pages." />
      <div className="mb-4 flex gap-1.5" role="group" aria-label="Review status">
        {TABS.map(([k, l]) => <Link key={k} href={`/admin/reviews?status=${k}`} aria-current={status === k ? 'true' : undefined} className={`btn btn-sm ${status === k ? 'border-ink bg-ink text-paper' : 'border-stone-300 hover:border-ink'}`}>{l}</Link>)}
      </div>
      <div className="admin-card">
        {reviews.length === 0 ? <EmptyState title={`No ${status} reviews`} /> : (
          <>
            <ul className="divide-y divide-stone-100">
              {reviews.map((r) => (
                <li key={r.id} className="space-y-2 px-4 py-4 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span aria-label={`${r.rating} out of 5`} className="tracking-widest">{'★'.repeat(r.rating)}<span className="text-stone-300">{'★'.repeat(5 - r.rating)}</span></span>
                    <span className="font-medium">{r.author_name}</span>
                    {r.is_verified_purchase && <Badge tone="success">Verified purchase</Badge>}
                    <span className="text-xs text-stone-400">{formatDateTime(r.created_at)}</span>
                  </div>
                  {r.products && <p className="text-xs text-stone-500">on <Link href={`/admin/products/${r.products.id}`} className="underline">{r.products.name}</Link></p>}
                  {r.title && <p className="font-medium">{r.title}</p>}
                  {r.body && <p className="whitespace-pre-wrap break-words text-stone-600">{r.body}</p>}
                  <ReviewActions id={r.id} status={r.status} />
                </li>
              ))}
            </ul>
            <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/admin/reviews" params={{ status }} />
          </>
        )}
      </div>
    </>
  );
}
