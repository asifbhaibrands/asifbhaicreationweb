import Link from 'next/link';
import { requirePageStaff } from '@/lib/auth/guards';
import { PageHeader } from '@/components/admin/page-header';
import { RangeFilter } from '@/components/admin/dashboard/range-filter';
import { ChartsLoader } from '@/components/admin/charts/charts-loader';
import { defaultBucket, getCustomerGrowth, getSalesByCategory, getStatusDistribution, getTimeseries, getTopProducts, resolveRange, type Bucket } from '@/lib/admin/analytics';
import { getSettings } from '@/lib/settings';
import { cn } from '@/lib/format';

export const metadata = { title: 'Analytics' };

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePageStaff('view_analytics');
  const sp = await searchParams;
  const range = resolveRange(sp);
  const bucket: Bucket = sp.bucket === 'month' ? 'month' : sp.bucket === 'day' ? 'day' : defaultBucket(range);
  const [series, growth, categories, top, statuses, settings] = await Promise.all([
    getTimeseries(range, bucket), getCustomerGrowth(range, bucket), getSalesByCategory(range), getTopProducts(range, 10), getStatusDistribution(range), getSettings(),
  ]);
  const toggle = (b: Bucket) => {
    const q = new URLSearchParams({ range: range.key, bucket: b });
    if (range.key === 'custom') { q.set('from', range.fromDate); q.set('to', range.toDate); }
    return `/admin/analytics?${q}`;
  };
  return (
    <>
      <PageHeader title="Analytics" description={`${range.label} · all figures are calculated live from your orders and customers.`}
        actions={
          <div className="flex gap-1.5" role="group" aria-label="Group by">
            {(['day', 'month'] as const).map((b) => (
              <Link key={b} href={toggle(b)} className={cn('btn btn-sm', bucket === b ? 'border-ink bg-ink text-paper' : 'border-stone-300 hover:border-ink')}>{b === 'day' ? 'Daily' : 'Monthly'}</Link>
            ))}
          </div>
        } />
      <RangeFilter basePath="/admin/analytics" range={range} extra={{ bucket }} />
      <ChartsLoader series={series} growth={growth} categories={categories} top={top} statuses={statuses} store={settings.store} />
    </>
  );
}
