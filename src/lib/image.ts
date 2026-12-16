/** Pure helpers (safe in server and client code): build optimised Cloudinary delivery URLs. */

export function isCloudinaryUrl(url?: string | null): boolean {
  return !!url && /^https:\/\/res\.cloudinary\.com\//.test(url);
}

/** f_auto (AVIF/WebP), q_auto, responsive width. Non-Cloudinary URLs are returned unchanged. */
export function optimizeImage(url: string, opts: { width?: number; height?: number; crop?: 'fill' | 'fit' | 'limit' } = {}): string {
  if (!isCloudinaryUrl(url)) return url;
  const t = ['f_auto', 'q_auto', 'dpr_auto'];
  if (opts.width) t.push(`w_${Math.round(opts.width)}`);
  if (opts.height) t.push(`h_${Math.round(opts.height)}`);
  t.push(`c_${opts.crop ?? (opts.height ? 'fill' : 'limit')}`);
  const m = url.match(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.*)$/);
  if (!m) return url;
  // drop any transformation segment already in the stored URL, keep the version + public id
  const rest = m[2].replace(/^(?:[a-z]_[^/]*\/)+/, '');
  return `${m[1]}${t.join(',')}/${rest}`;
}

/** next/image loader: Cloudinary does the resizing for Cloudinary URLs; everything else uses its own URL. */
export function imageLoader({ src, width, quality }: { src: string; width: number; quality?: number }): string {
  if (isCloudinaryUrl(src)) return optimizeImage(src, { width }).replace('q_auto', `q_${quality ?? 'auto'}`);
  return src;
}
