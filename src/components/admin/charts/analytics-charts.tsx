'use client';
import { TimeLine, Bars, Donut, STATUS_COLORS, ACCENT, INK, type StoreFmt } from './charts';
import type { GrowthPoint, SeriesPoint } from '@/lib/admin/analytics';

export interface AnalyticsData {
  series: SeriesPoint[];
  growth: GrowthPoint[];
  categories: { category: string; sales: number; units: number }[];
  top: { name: string; units: number; sales: number }[];
  statuses: { status: string; count: number }[];
  store: StoreFmt;
}

function Card({ title, note, children, empty, className = '' }: { title: string; note?: string; children: React.ReactNode; empty: boolean; className?: string }) {
  return (
    <section className={`admin-card p-4 sm:p-5 ${className}`}>
      <h2 className="font-sans text-sm font-medium uppercase tracking-wider2">{title}</h2>
      {note && <p className="mt-0.5 text-xs text-stone-500">{note}</p>}
      <div className="relative mt-4 h-64 sm:h-72">
        {empty ? <div className="flex h-full items-center justify-center text-sm text-stone-400">No data in this period</div> : children}
      </div>
    </section>
  );
}

export default function AnalyticsCharts({ series, growth, categories, top, statuses, store }: AnalyticsData) {
  const labels = series.map((s) => s.bucket);
  const hasSeries = series.some((s) => s.orders > 0);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Revenue over time" note="Paid orders only (COD counts once delivered)" empty={!hasSeries} className="lg:col-span-2">
        <TimeLine store={store} money labels={labels} datasets={[{ label: 'Revenue', data: series.map((s) => Number(s.revenue)), color: INK }]} />
      </Card>
      <Card title="Sales" note="Booked sales = all non-cancelled orders vs paid revenue" empty={!hasSeries}>
        <Bars store={store} money label="Booked sales" labels={labels} data={series.map((s) => Number(s.booked_sales))} color={ACCENT} />
      </Card>
      <Card title="Orders over time" empty={!hasSeries}>
        <TimeLine store={store} labels={labels} datasets={[{ label: 'Orders', data: series.map((s) => Number(s.orders)), color: INK }]} />
      </Card>
      <Card title="Sales by category" empty={!categories.length}>
        <Donut store={store} money labels={categories.map((c) => c.category)} data={categories.map((c) => Number(c.sales))} />
      </Card>
      <Card title="Best-selling products" note="By units sold" empty={!top.length}>
        <Bars store={store} horizontal label="Units sold" labels={top.map((t) => t.name)} data={top.map((t) => Number(t.units))} />
      </Card>
      <Card title="Order status" empty={!statuses.length}>
        <Donut store={store} labels={statuses.map((s) => s.status)} data={statuses.map((s) => Number(s.count))} colors={statuses.map((s) => STATUS_COLORS[s.status] ?? '#9a968f')} />
      </Card>
      <Card title="Customer growth" note="Total customers (line) and new customers per period" empty={!growth.length || growth.every((g) => g.total_customers === 0)}>
        <TimeLine store={store} labels={growth.map((g) => g.bucket)} datasets={[
          { label: 'Total customers', data: growth.map((g) => Number(g.total_customers)), color: INK },
          { label: 'New customers', data: growth.map((g) => Number(g.new_customers)), color: ACCENT, dashed: true },
        ]} />
      </Card>
    </div>
  );
}
