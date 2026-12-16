/* eslint-disable @next/next/no-img-element */
import { isCloudinaryUrl, optimizeImage } from '@/lib/image';

const WIDTHS = [640, 1080, 1600, 2400];

/**
 * Responsive banner image: a real <picture> so phones download ONLY the mobile art (no double download),
 * Cloudinary delivers AVIF/WebP at the right width. The parent supplies the aspect-ratio box (no layout shift).
 */
export function BannerPicture({ src, mobileSrc, alt, priority = false, className = '' }: { src: string; mobileSrc?: string | null; alt: string; priority?: boolean; className?: string }) {
  const set = (u: string, widths = WIDTHS) => (isCloudinaryUrl(u) ? widths.map((w) => `${optimizeImage(u, { width: w })} ${w}w`).join(', ') : undefined);
  const mobile = mobileSrc || null;
  return (
    <picture>
      {mobile && <source media="(max-width: 767px)" srcSet={set(mobile, [480, 768, 1080]) ?? mobile} sizes="100vw" />}
      <img
        src={isCloudinaryUrl(src) ? optimizeImage(src, { width: 1600 }) : src}
        srcSet={set(src)} sizes="100vw" alt={alt}
        loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'} decoding="async"
        className={`absolute inset-0 h-full w-full object-cover ${className}`}
      />
    </picture>
  );
}
