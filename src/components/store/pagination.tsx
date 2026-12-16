import Link from 'next/link';

/** Crawlable numbered pagination (real links, preserves active filters). */
export function Pagination({ page, pages, basePath, params }: { page: number; pages: number; basePath: string; params: Record<string, string | undefined> }) {
  if (pages <= 1) return null;
  const href = (p: number) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => v && k !== 'page' && q.set(k, v));
    if (p > 1) q.set('page', String(p));
    const s = q.toString();
    return s ? `${basePath}?${s}` : basePath;
  };
  const nums: (number | '…')[] = [];
  for (let i = 1; i <= pages; i++) if (i === 1 || i === pages || Math.abs(i - page) <= 1) nums.push(i); else if (nums[nums.length - 1] !== '…') nums.push('…');
  return (
    <nav aria-label="Pagination" className="mt-14 flex items-center justify-center gap-1 text-sm">
      {page > 1 && <Link rel="prev" href={href(page - 1)} className="px-3 py-2 text-[12px] uppercase tracking-wider2 hover:opacity-60">Prev</Link>}
      {nums.map((n, i) => n === '…' ? <span key={`e${i}`} className="px-2 text-stone-400">…</span> : (
        <Link key={n} href={href(n)} aria-current={n === page ? 'page' : undefined} className={`h-9 min-w-9 px-2 text-center leading-9 ${n === page ? 'bg-ink text-paper' : 'hover:bg-stone-100'}`}>{n}</Link>
      ))}
      {page < pages && <Link rel="next" href={href(page + 1)} className="px-3 py-2 text-[12px] uppercase tracking-wider2 hover:opacity-60">Next</Link>}
    </nav>
  );
}
