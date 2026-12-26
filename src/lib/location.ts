import type { BusinessSettings } from './types';

type Address = BusinessSettings['address'];

/** https links to Google Maps only: the share link (maps.app.goo.gl), goo.gl/maps, maps.google and google /maps pages */
export function isGoogleMapsUrl(value: string): boolean {
  let u: URL;
  try {
    u = new URL(value);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' || u.username || u.password) return false;
  const host = u.hostname.toLowerCase();
  if (host === 'maps.app.goo.gl') return true;
  if (host === 'goo.gl') return u.pathname.startsWith('/maps');
  if (/^maps\.google\.(com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(host)) return true;
  if (/^(www\.)?google\.(com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(host)) return u.pathname.startsWith('/maps');
  return false;
}

/**
 * What the public site may show. `configured` is false until the owner enters a street address, city or map
 * link (a country on its own is only the database default, not a location), so nothing is shown before then.
 */
export function boutiqueLocation(a: Address) {
  const hasText = Boolean(a.address_line?.trim() || a.city?.trim());
  const text = hasText ? [a.address_line, a.city, a.province, a.postal_code, a.country].map((p) => p?.trim()).filter(Boolean).join(', ') : '';
  const coords = typeof a.latitude === 'number' && typeof a.longitude === 'number' ? `${a.latitude},${a.longitude}` : null;
  const mapUrl = a.google_maps_url && isGoogleMapsUrl(a.google_maps_url) ? a.google_maps_url
    : coords ? `https://www.google.com/maps/search/?api=1&query=${coords}`
    : null;
  return { configured: Boolean(text || mapUrl), text, mapUrl };
}
