import type { BusinessSettings } from './types';

type StoreFmt = Pick<BusinessSettings['store'], 'currency' | 'currency_locale' | 'currency_display'>;
const DEFAULT: StoreFmt = { currency: 'PKR', currency_locale: 'en-PK', currency_display: 'code' };

export function formatPrice(amount: number | string | null | undefined, store: Partial<StoreFmt> = DEFAULT): string {
  const n = Number(amount ?? 0);
  const s = { ...DEFAULT, ...store };
  try {
    return new Intl.NumberFormat(s.currency_locale, {
      style: 'currency', currency: s.currency, currencyDisplay: s.currency_display,
      minimumFractionDigits: 0, maximumFractionDigits: 2,
    }).format(n).replace(/ /g, ' ');
  } catch {
    return `${s.currency} ${n.toLocaleString()}`;
  }
}

export function formatDate(iso: string | Date | null | undefined, opts: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }, tz = 'Asia/Karachi') {
  if (!iso) return '';
  return new Intl.DateTimeFormat('en-GB', { ...opts, timeZone: tz }).format(new Date(iso));
}
export const formatDateTime = (iso: string | Date | null | undefined) => formatDate(iso, { dateStyle: 'medium', timeStyle: 'short' });

export const slugify = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export const cn = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');

/** Effective price of a product (sale price when set). Variant override wins when present. */
export function effectivePrice(p: { base_price: number; sale_price: number | null }, v?: { price_override: number | null } | null) {
  if (v?.price_override != null) return Number(v.price_override);
  return Number(p.sale_price ?? p.base_price);
}
