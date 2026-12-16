'use client';
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement, Tooltip, Legend, Filler,
  type ChartOptions,
} from 'chart.js';
import { Line, Bar, Doughnut } from 'react-chartjs-2';
import { formatPrice } from '@/lib/format';
import type { BusinessSettings } from '@/lib/types';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement, Tooltip, Legend, Filler);

export type StoreFmt = Pick<BusinessSettings['store'], 'currency' | 'currency_locale' | 'currency_display'>;

/** Brand: black / white / neutral, with an accessible categorical set (distinct in hue AND lightness) for part-to-whole charts. */
export const INK = '#0a0a0a';
export const ACCENT = '#8a6d3b';
export const NEUTRAL = '#9a968f';
export const CATEGORICAL = ['#0a0a0a', '#8a6d3b', '#3b6ea5', '#b5484a', '#4f8a67', '#7a62a8', '#c9a227', '#6f6b65'];
export const STATUS_COLORS: Record<string, string> = {
  pending: '#c9a227', confirmed: '#3b6ea5', processing: '#7a62a8', shipped: '#4f8a67', delivered: '#0a0a0a', cancelled: '#b5484a',
};

const base: ChartOptions<'line' | 'bar'> = {
  responsive: true, maintainAspectRatio: false,
  plugins: { legend: { labels: { boxWidth: 10, boxHeight: 10, font: { size: 11 } } } },
  scales: { x: { grid: { display: false }, ticks: { font: { size: 11 }, maxRotation: 0, autoSkipPadding: 12 } }, y: { beginAtZero: true, grid: { color: '#efedea' }, ticks: { font: { size: 11 } } } },
};

export function TimeLine({ labels, datasets, money, store }: {
  labels: string[]; datasets: { label: string; data: number[]; color?: string; dashed?: boolean }[]; money?: boolean; store: StoreFmt;
}) {
  const fmt = (v: number) => (money ? formatPrice(v, store) : String(v));
  return (
    <Line
      aria-label="Line chart" role="img"
      data={{ labels, datasets: datasets.map((d, i) => ({
        label: d.label, data: d.data, borderColor: d.color ?? CATEGORICAL[i], backgroundColor: (d.color ?? CATEGORICAL[i]) + '14',
        borderWidth: 2, pointRadius: labels.length > 45 ? 0 : 2, pointHoverRadius: 4, tension: 0.25, fill: datasets.length === 1, borderDash: d.dashed ? [5, 4] : undefined,
      })) }}
      options={{ ...base, plugins: { ...base.plugins, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt(Number(c.parsed.y))}` } } },
        scales: { ...base.scales, y: { ...base.scales!.y, ticks: { font: { size: 11 }, callback: (v) => (money ? compact(Number(v)) : String(v)) } } } } as ChartOptions<'line'>}
    />
  );
}

export function Bars({ labels, data, label, horizontal, money, store, color = INK }: {
  labels: string[]; data: number[]; label: string; horizontal?: boolean; money?: boolean; store: StoreFmt; color?: string;
}) {
  const fmt = (v: number) => (money ? formatPrice(v, store) : String(v));
  return (
    <Bar
      aria-label="Bar chart" role="img"
      data={{ labels, datasets: [{ label, data, backgroundColor: color, borderRadius: 2, maxBarThickness: 28 }] }}
      options={{
        ...(base as ChartOptions<'bar'>), indexAxis: horizontal ? 'y' : 'x',
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${label}: ${fmt(Number(horizontal ? c.parsed.x : c.parsed.y))}` } } },
        scales: horizontal
          ? { x: { beginAtZero: true, grid: { color: '#efedea' }, ticks: { font: { size: 11 } } }, y: { grid: { display: false }, ticks: { font: { size: 11 } } } }
          : base.scales,
      } as ChartOptions<'bar'>}
    />
  );
}

export function Donut({ labels, data, colors, money, store }: { labels: string[]; data: number[]; colors?: string[]; money?: boolean; store: StoreFmt }) {
  const total = data.reduce((a, b) => a + b, 0) || 1;
  return (
    <Doughnut
      aria-label="Doughnut chart" role="img"
      data={{ labels, datasets: [{ data, backgroundColor: colors ?? CATEGORICAL, borderColor: '#fff', borderWidth: 2 }] }}
      options={{
        responsive: true, maintainAspectRatio: false, cutout: '62%',
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 10, boxHeight: 10, font: { size: 11 } } },
          tooltip: { callbacks: { label: (c) => { const v = Number(c.parsed); return ` ${c.label}: ${money ? formatPrice(v, store) : v} (${Math.round((v / total) * 100)}%)`; } } },
        },
      }}
    />
  );
}

function compact(v: number) {
  return new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(v);
}
