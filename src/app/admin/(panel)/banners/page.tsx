import Link from 'next/link';
import { requirePageStaff } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { formatDateTime } from '@/lib/format';
import { PageHeader } from '@/components/admin/page-header';
import { Badge, EmptyState } from '@/components/ui/feedback';
import { SmartImage } from '@/components/ui/smart-image';
import type { BannerFormData } from '@/components/admin/banners/banner-form';
import { BannerFormClient } from '@/components/admin/banners/banner-form-client';
import { PLACEMENT_LABELS } from '@/lib/validation/admin-catalog';
import { BannerToggle } from '@/components/admin/banners/banner-toggle';

export const metadata = { title: 'Banners' };

export default async function BannersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePageStaff('manage_banners');
  const sp = await searchParams;
  const { data } = await createSupabaseAdmin().from('homepage_banners').select('*').order('placement').order('sort_order');
  const list = data ?? [];
  const editing = sp.edit && sp.edit !== 'new' ? list.find((b) => b.id === sp.edit) : undefined;
  const initial: BannerFormData | null = editing ? {
    id: editing.id, placement: editing.placement, eyebrow: editing.eyebrow ?? '', title: editing.title ?? '', subtitle: editing.subtitle ?? '',
    cta_label: editing.cta_label ?? '', cta_url: editing.cta_url ?? '',
    image: editing.image_url ? [{ url: editing.image_url, public_id: editing.image_public_id, alt_text: editing.image_alt }] : [],
    mobile_image: editing.mobile_image_url ? [{ url: editing.mobile_image_url, public_id: editing.mobile_public_id, alt_text: null }] : [],
    text_theme: editing.text_theme, sort_order: editing.sort_order, is_active: editing.is_active,
    // datetime-local values depend on the viewer's timezone, so the client converts these ISO strings
    starts_at: editing.starts_at ?? '', ends_at: editing.ends_at ?? '',
  } : null;
  const showForm = sp.edit === 'new' || !!editing;
  const now = Date.now();

  return (
    <>
      <PageHeader title="Homepage banners" description="Hero text and promotional blocks shown on the homepage." actions={!showForm ? <Link href="/admin/banners?edit=new" className="btn-primary">Add banner</Link> : undefined} />
      {showForm && <BannerFormClient key={editing?.id ?? 'new'} initial={initial} />}
      <div className="admin-card overflow-hidden">
        {list.length === 0 ? <EmptyState title="No banners yet" body="Add a hero banner to feature a collection or campaign on the homepage." action={<Link href="/admin/banners?edit=new" className="btn-primary">Add banner</Link>} /> : (
          <ul className="divide-y divide-stone-100">
            {list.map((b) => {
              const scheduled = b.starts_at && Date.parse(b.starts_at) > now;
              const expired = b.ends_at && Date.parse(b.ends_at) < now;
              return (
                <li key={b.id} className="flex flex-wrap items-center gap-3 p-4">
                  <span className={`relative h-14 w-24 shrink-0 overflow-hidden ${b.placement === 'hero' ? 'bg-black' : 'bg-stone-100'}`}>{b.placement !== 'hero' && <SmartImage src={b.image_url} alt={b.image_alt ?? b.title ?? 'Banner'} fill sizes="96px" className="object-cover" />}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{b.title || '(no title)'}</p>
                    <p className="truncate text-xs text-stone-500">{PLACEMENT_LABELS[b.placement as keyof typeof PLACEMENT_LABELS]} · order {b.sort_order}{b.starts_at ? ` · from ${formatDateTime(b.starts_at)}` : ''}{b.ends_at ? ` · until ${formatDateTime(b.ends_at)}` : ''}</p>
                  </div>
                  {!b.is_active ? <Badge>Inactive</Badge> : expired ? <Badge tone="neutral">Expired</Badge> : scheduled ? <Badge tone="info">Scheduled</Badge> : <Badge tone="success">Live</Badge>}
                  <BannerToggle id={b.id} active={b.is_active} />
                  <Link href={`/admin/banners?edit=${b.id}`} className="btn-outline btn-sm">Edit</Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
