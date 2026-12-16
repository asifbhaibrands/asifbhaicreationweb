import Link from 'next/link';
import type { DateRange } from '@/lib/admin/analytics';
import { cn } from '@/lib/format';

const PRESETS = [['7d', '7 days'], ['30d', '30 days'], ['90d', '90 days'], ['month', 'This month']] as const;

/** Server-rendered date range filter (presets + custom). All state lives in the URL. */
export function RangeFilter({ basePath, range, extra = {} }: { basePath: string; range: DateRange; extra?: Record<string, string | undefined> }) {
  const qs = (o: Record<string, string>) => {
    const q = new URLSearchParams();
    Object.entries({ ...extra, ...o }).forEach(([k, v]) => v && q.set(k, v));
    return `${basePath}?${q.toString()}`;
  };
  return (
    <div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Date range">
        {PRESETS.map(([k, label]) => (
          <Link key={k} href={qs({ range: k })} aria-current={range.key === k ? 'true' : undefined}
            className={cn('btn btn-sm', range.key === k ? 'border-ink bg-ink text-paper' : 'border-stone-300 hover:border-ink')}>{label}</Link>
        ))}
      </div>
      <form method="get" action={basePath} className="flex flex-wrap items-end gap-2">
        {Object.entries(extra).map(([k, v]) => v && <input key={k} type="hidden" name={k} value={v} />)}
        <input type="hidden" name="range" value="custom" />
        <label className="text-[11px] uppercase tracking-wider2 text-stone-500">From
          <input type="date" name="from" defaultValue={range.fromDate} required className="field-input mt-1 !py-2" /></label>
        <label className="text-[11px] uppercase tracking-wider2 text-stone-500">To
          <input type="date" name="to" defaultValue={range.toDate} required className="field-input mt-1 !py-2" /></label>
        <button className="btn-outline btn-sm !py-2.5">Apply</button>
      </form>
    </div>
  );
}
