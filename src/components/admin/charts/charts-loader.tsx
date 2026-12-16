'use client';
import dynamic from 'next/dynamic';
import type { AnalyticsData } from './analytics-charts';

/** Chart.js is loaded only on this page, only in the browser (keeps it out of every other bundle). */
const AnalyticsCharts = dynamic(() => import('./analytics-charts'), {
  ssr: false,
  loading: () => <div className="grid gap-4 lg:grid-cols-2">{[0, 1, 2, 3].map((i) => <div key={i} className="admin-card h-80 animate-pulse bg-stone-100" />)}</div>,
});

export function ChartsLoader(props: AnalyticsData) {
  return <AnalyticsCharts {...props} />;
}
