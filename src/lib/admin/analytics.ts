import 'server-only';
import { createSupabaseAdmin } from '@/lib/supabase/admin';

export const TZ = 'Asia/Karachi';
const OFFSET = '+05:00'; // Pakistan has no DST

export type RangeKey = '7d' | '30d' | '90d' | 'month' | 'custom';
export interface DateRange { key: RangeKey; fromDate: string; toDate: string; from: string; to: string; days: number; label: string }

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const todayKarachi = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
export function addDays(d: string, n: number) {
  const dt = new Date(`${d}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
}
const diffDays = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000) + 1;

/** Resolve ?range=&from=&to= into an inclusive Karachi-local date range, as timestamptz bounds [from, to). */
export function resolveRange(sp: { range?: string; from?: string; to?: string }): DateRange {
  const today = todayKarachi();
  let key = (['7d', '30d', '90d', 'month', 'custom'].includes(sp.range ?? '') ? sp.range : '30d') as RangeKey;
  let fromDate = addDays(today, -29);
  let toDate = today;
  if (key === '7d') fromDate = addDays(today, -6);
  else if (key === '90d') fromDate = addDays(today, -89);
  else if (key === 'month') fromDate = `${today.slice(0, 7)}-01`;
  else if (key === 'custom') {
    if (sp.from && sp.to && DATE.test(sp.from) && DATE.test(sp.to) && sp.from <= sp.to && diffDays(sp.from, sp.to) <= 366) {
      fromDate = sp.from; toDate = sp.to;
    } else key = '30d';
  }
  const labels: Record<RangeKey, string> = { '7d': 'Last 7 days', '30d': 'Last 30 days', '90d': 'Last 90 days', month: 'This month', custom: `${fromDate} to ${toDate}` };
  return {
    key, fromDate, toDate,
    from: `${fromDate}T00:00:00${OFFSET}`,
    to: `${addDays(toDate, 1)}T00:00:00${OFFSET}`,
    days: diffDays(fromDate, toDate),
    label: labels[key],
  };
}

export type Bucket = 'day' | 'month';
export const defaultBucket = (r: DateRange): Bucket => (r.days > 92 ? 'month' : 'day');

export interface Overview {
  revenue: number; booked_sales: number; orders: number; pending_orders: number; completed_orders: number; cancelled_orders: number;
  new_customers: number; total_customers: number; total_products: number; low_stock_variants: number; out_of_stock_variants: number;
}
export interface SeriesPoint { bucket: string; orders: number; booked_sales: number; revenue: number }
export interface GrowthPoint { bucket: string; new_customers: number; total_customers: number }

async function rpc<T>(fn: string, args: Record<string, unknown>, fallback: T): Promise<T> {
  const { data, error } = await createSupabaseAdmin().rpc(fn, args);
  if (error) { console.error(`[analytics] ${fn}`, error.message); return fallback; }
  return (data as T) ?? fallback;
}

const EMPTY_OVERVIEW: Overview = { revenue: 0, booked_sales: 0, orders: 0, pending_orders: 0, completed_orders: 0, cancelled_orders: 0, new_customers: 0, total_customers: 0, total_products: 0, low_stock_variants: 0, out_of_stock_variants: 0 };

export const getOverview = async (r: DateRange) => ({ ...EMPTY_OVERVIEW, ...(await rpc<Partial<Overview>>('analytics_overview', { p_from: r.from, p_to: r.to }, {})) });
export const getTimeseries = (r: DateRange, bucket: Bucket) => rpc<SeriesPoint[]>('analytics_timeseries', { p_from: r.from, p_to: r.to, p_bucket: bucket, p_tz: TZ }, []);
export const getSalesByCategory = (r: DateRange) => rpc<{ category: string; sales: number; units: number }[]>('analytics_sales_by_category', { p_from: r.from, p_to: r.to }, []);
export const getTopProducts = (r: DateRange, limit = 10) => rpc<{ name: string; units: number; sales: number }[]>('analytics_top_products', { p_from: r.from, p_to: r.to, p_limit: limit }, []);
export const getStatusDistribution = (r: DateRange) => rpc<{ status: string; count: number }[]>('analytics_status_distribution', { p_from: r.from, p_to: r.to }, []);
export const getCustomerGrowth = (r: DateRange, bucket: Bucket) => rpc<GrowthPoint[]>('analytics_customer_growth', { p_from: r.from, p_to: r.to, p_bucket: bucket, p_tz: TZ }, []);

export interface LowStockRow { id: string; sku: string; size: string | null; color: string | null; stock_quantity: number; low_stock_threshold: number; product: { id: string; name: string; slug: string } }

/**
 * Variants at or below their own threshold (PostgREST cannot compare two columns, so we pull the small set of
 * variants with <= 100 units and compare in code).
 */
export async function getStockAlerts(kind: 'low' | 'out' | 'both', limit = 200): Promise<LowStockRow[]> {
  const { data } = await createSupabaseAdmin()
    .from('product_variants')
    .select('id, sku, size, color, stock_quantity, low_stock_threshold, products!inner(id, name, slug, status)')
    .eq('is_active', true).eq('products.status', 'published')
    .lte('stock_quantity', 100).order('stock_quantity', { ascending: true }).limit(2000);
  const rows = ((data ?? []) as unknown as Array<Omit<LowStockRow, 'product'> & { products: LowStockRow['product'] }>).map(({ products, ...v }) => ({ ...v, product: products }));
  return rows.filter((v) => (kind !== 'low' && v.stock_quantity === 0) || (kind !== 'out' && v.stock_quantity > 0 && v.stock_quantity <= v.low_stock_threshold)).slice(0, limit);
}
