'use client';
import Image, { type ImageProps } from 'next/image';
import { imageLoader, isCloudinaryUrl } from '@/lib/image';

type Props = Omit<ImageProps, 'loader' | 'src' | 'alt'> & { src?: string | null; alt: string };

/**
 * Image wrapper used everywhere. Cloudinary images are resized/format-converted by Cloudinary (f_auto,q_auto);
 * local images (e.g. /brand, /seed) go through Next's optimiser. Renders a neutral placeholder when there is no src.
 */
export function SmartImage({ src, alt, className, fill, sizes, ...rest }: Props) {
  if (!src) {
    return <div className={`bg-stone-100 ${fill ? 'absolute inset-0' : ''} ${className ?? ''}`} role="img" aria-label={alt} />;
  }
  const useLoader = isCloudinaryUrl(src);
  return (
    <Image
      src={src}
      alt={alt}
      className={className}
      fill={fill}
      sizes={sizes ?? (fill ? '100vw' : undefined)}
      loader={useLoader ? imageLoader : undefined}
      {...rest}
    />
  );
}
