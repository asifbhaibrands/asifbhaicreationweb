import Link from 'next/link';
import { requirePageStaff } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { CONTENT_SCHEMAS, CONTENT_KEYS, type ContentKey } from '@/lib/validation/admin-catalog';
import { PageHeader } from '@/components/admin/page-header';
import { ContentEditor } from '@/components/admin/content/content-editor';
import { cn } from '@/lib/format';

export const metadata = { title: 'Website content' };

const LABELS: Record<ContentKey, string> = {
  'home.sections': 'Homepage', about: 'About us', contact: 'Contact', faq: 'FAQ', footer: 'Footer',
  newsletter: 'Newsletter', announcement: 'Announcement bar', size_guide: 'Size guide',
};

export default async function ContentPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePageStaff('manage_content');
  const sp = await searchParams;
  const key: ContentKey = (CONTENT_KEYS as string[]).includes(sp.key ?? '') ? (sp.key as ContentKey) : 'home.sections';
  const { data } = await createSupabaseAdmin().from('website_content').select('content').eq('key', key).maybeSingle();
  // normalise through the schema so the editor always starts from a complete, valid shape
  const parsed = CONTENT_SCHEMAS[key].safeParse(data?.content ?? {});
  const initial = (parsed.success ? parsed.data : CONTENT_SCHEMAS[key].parse({})) as Record<string, unknown>;

  return (
    <>
      <PageHeader title="Website content" description="Edit the text and sections that appear across the storefront. Changes go live immediately." />
      <nav className="mb-5 flex gap-1 overflow-x-auto border-b border-stone-200" aria-label="Content sections">
        {CONTENT_KEYS.map((k) => (
          <Link key={k} href={`/admin/content?key=${k}`} className={cn('whitespace-nowrap border-b-2 px-3 py-2.5 text-xs uppercase tracking-wider2', k === key ? 'border-ink text-ink' : 'border-transparent text-stone-500 hover:text-ink')}>{LABELS[k]}</Link>
        ))}
      </nav>
      <ContentEditor key={key} contentKey={key} initial={initial} />
    </>
  );
}
