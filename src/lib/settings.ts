import 'server-only';
import { unstable_cache } from 'next/cache';
import { createSupabasePublic } from '@/lib/supabase/public';
import type { BusinessSettings } from './types';

const FALLBACK: BusinessSettings = {
  general: { business_name: 'Asif Bhai Creation', boutique_name: 'Asif Bhai Creation', description: '', email: '', phone: '', whatsapp: '' },
  address: { country: 'Pakistan', province: '', city: '', address_line: '', postal_code: '', google_maps_url: '', latitude: null, longitude: null },
  branding: {
    logo_url: '/brand/asif_bhai_creation_logo.png', logo_public_id: '', footer_logo_url: '/brand/asif_bhai_creation_logo.png', footer_logo_public_id: '',
    favicon_url: '', favicon_public_id: '', primary_color: '#0a0a0a', accent_color: '#8a6d3b',
  },
  social: { instagram: '', facebook: '', tiktok: '', pinterest: '', youtube: '', other: [] },
  store: {
    currency: 'PKR', currency_locale: 'en-PK', currency_display: 'code', default_shipping: 0, free_shipping_threshold: null,
    store_available: true, maintenance_mode: false, cod_enabled: true, online_payment_enabled: false, online_payment_label: 'Pay online',
    auto_confirm_cod: false, low_stock_default: 3,
  },
  policies: { privacy: '', terms: '', returns: '', refunds: '', shipping: '' },
  seo: { default_title: 'Asif Bhai Creation', default_description: '', og_image_url: '', organization_name: 'Asif Bhai Creation', organization_same_as: [] },
};

/** Single source of truth for business details. Cached; call revalidateTag('settings') after an update. */
export const getSettings = unstable_cache(
  async (): Promise<BusinessSettings> => {
    const { data, error } = await createSupabasePublic().from('business_settings').select('*').eq('id', true).maybeSingle();
    if (error || !data) {
      if (error) console.error('[settings] load failed', error.message);
      return FALLBACK;
    }
    const merge = <K extends keyof BusinessSettings>(k: K) => ({ ...FALLBACK[k], ...(data[k] as object) }) as BusinessSettings[K];
    return {
      general: merge('general'), address: merge('address'), branding: merge('branding'), social: merge('social'),
      store: merge('store'), policies: merge('policies'), seo: merge('seo'),
    };
  },
  ['business-settings'],
  { tags: ['settings'], revalidate: 300 },
);

/** Keyed website content blocks (about, contact, faq, footer, home.sections, newsletter, announcement ...). */
export const getContent = unstable_cache(
  async <T = Record<string, unknown>>(key: string): Promise<T | null> => {
    const { data } = await createSupabasePublic().from('website_content').select('content').eq('key', key).maybeSingle();
    return (data?.content as T) ?? null;
  },
  ['website-content'],
  { tags: ['content'], revalidate: 300 },
);

export function whatsappLink(number: string, text?: string) {
  const digits = (number || '').replace(/[^\d]/g, '');
  if (!digits) return null;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}
