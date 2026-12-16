import Link from 'next/link';

/** Server-rendered pagination that preserves the other query-string filters. */
export function Pagination({ page, pageSize, total, basePath, params = {} }: {
  page: number; pageSize: number; total: number; basePath: string; params?: Record<string, string | undefined>;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return <p className="px-4 py-3 text-xs text-stone-500">{total} result{total === 1 ? '' : 's'}</p>;
  const href = (p: number) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => v && q.set(k, v));
    q.set('page', String(p));
    return `${basePath}?${q.toString()}`;
  };
  return (
    <div className="flex items-center justify-between gap-3 border-t border-stone-200 px-4 py-3 text-sm">
      <span className="text-xs text-stone-500">{total} results · page {page} of {pages}</span>
      <div className="flex gap-2">
        {page > 1 ? <Link className="btn-outline btn-sm" href={href(page - 1)}>Previous</Link> : <span className="btn-outline btn-sm pointer-events-none opacity-40">Previous</span>}
        {page < pages ? <Link className="btn-outline btn-sm" href={href(page + 1)}>Next</Link> : <span className="btn-outline btn-sm pointer-events-none opacity-40">Next</span>}
      </div>
    </div>
  );
}
