import Link from 'next/link';
import { requirePageOwner } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { PageHeader } from '@/components/admin/page-header';
import { Pagination } from '@/components/admin/pagination';
import { EmptyState } from '@/components/ui/feedback';
import { Input } from '@/components/ui/form';
import { addDays } from '@/lib/admin/analytics';
import { formatDateTime } from '@/lib/format';

export const metadata = { title: 'Audit log' };
const PAGE_SIZE = 40;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePageOwner();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const clean = (s?: string) => (s ?? '').trim().replace(/[%,()*\\]/g, ' ').slice(0, 80);
  const actor = clean(sp.actor), action = clean(sp.action), entity = clean(sp.entity);

  let q = createSupabaseAdmin().from('audit_logs').select('*', { count: 'exact' }).order('created_at', { ascending: false });
  if (actor) q = q.ilike('actor_email', `%${actor}%`);
  if (action) q = q.ilike('action', `%${action}%`);
  if (entity) q = q.ilike('entity_type', `%${entity}%`);
  if (sp.from && DATE.test(sp.from)) q = q.gte('created_at', `${sp.from}T00:00:00+05:00`);
  if (sp.to && DATE.test(sp.to)) q = q.lt('created_at', `${addDays(sp.to, 1)}T00:00:00+05:00`);
  const { data, count } = await q.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  const rows = data ?? [];

  return (
    <>
      <PageHeader title="Audit log" description="Who changed what, and when. Visible to the owner only." />
      <form method="get" className="admin-card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
        <Input name="actor" defaultValue={sp.actor} placeholder="Staff email" aria-label="Actor email" />
        <Input name="action" defaultValue={sp.action} placeholder="Action e.g. order." aria-label="Action" />
        <Input name="entity" defaultValue={sp.entity} placeholder="Entity e.g. product" aria-label="Entity type" />
        <Input type="date" name="from" defaultValue={sp.from} aria-label="From date" />
        <Input type="date" name="to" defaultValue={sp.to} aria-label="To date" />
        <div className="flex gap-2"><button className="btn-primary btn-sm flex-1">Filter</button><Link href="/admin/audit" className="btn-ghost btn-sm">Reset</Link></div>
      </form>
      <div className="admin-card">
        {rows.length === 0 ? <EmptyState title="No entries found" /> : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px]">
                <thead><tr className="border-b border-stone-200"><th className="admin-th">When</th><th className="admin-th">Who</th><th className="admin-th">Action</th><th className="admin-th">Entity</th><th className="admin-th">Details</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b border-stone-100 align-top last:border-0">
                      <td className="admin-td whitespace-nowrap text-xs">{formatDateTime(r.created_at)}</td>
                      <td className="admin-td"><div className="max-w-[200px] truncate">{r.actor_email ?? 'System'}</div><div className="text-xs capitalize text-stone-500">{r.actor_role}</div></td>
                      <td className="admin-td font-medium">{r.action}</td>
                      <td className="admin-td text-xs">{r.entity_type}{r.entity_id && <div className="max-w-[140px] truncate text-stone-500" title={r.entity_id}>{r.entity_id}</div>}</td>
                      <td className="admin-td">
                        <details className="text-xs"><summary className="cursor-pointer underline">View</summary>
                          <pre className="mt-2 max-w-[320px] overflow-x-auto whitespace-pre-wrap break-words rounded bg-stone-50 p-2">{JSON.stringify(r.metadata, null, 2)}{r.ip ? `\nIP: ${r.ip}` : ''}</pre>
                        </details>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/admin/audit" params={{ actor: sp.actor, action: sp.action, entity: sp.entity, from: sp.from, to: sp.to }} />
          </>
        )}
      </div>
    </>
  );
}
