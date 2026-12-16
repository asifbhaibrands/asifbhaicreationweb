'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { BannerPicture } from './banner-picture';
import type { Banner } from '@/lib/types';

type Slide = Pick<Banner, 'id' | 'eyebrow' | 'title' | 'subtitle' | 'cta_label' | 'cta_url' | 'image_url' | 'mobile_image_url' | 'image_alt' | 'text_theme'>;

/** Full-bleed hero. Only the FIRST slide is eager/high priority (LCP); others load lazily. Cross-fades if several banners exist. */
export function HeroBanners({ slides }: { slides: Slide[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (slides.length < 2 || paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setI((n) => (n + 1) % slides.length), 6500);
    return () => clearInterval(t);
  }, [slides.length, paused]);

  return (
    <section aria-roledescription="carousel" aria-label="Featured" className="relative aspect-[4/5] w-full overflow-hidden bg-stone-100 sm:aspect-[16/10] lg:aspect-[16/8]"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      {slides.map((s, idx) => {
        const dark = s.text_theme === 'dark';
        return (
          <div key={s.id} className={`absolute inset-0 transition-opacity duration-1000 ${idx === i ? 'opacity-100' : 'pointer-events-none opacity-0'}`} aria-hidden={idx !== i}>
            {s.image_url && <BannerPicture src={s.image_url} mobileSrc={s.mobile_image_url} alt={s.image_alt || s.title || ''} priority={idx === 0} />}
            <div className={`absolute inset-0 ${dark ? 'bg-gradient-to-t from-paper/40 to-transparent' : 'bg-gradient-to-t from-ink/50 via-ink/10 to-transparent'}`} />
            <div className={`container-page absolute inset-x-0 bottom-0 pb-10 sm:pb-16 ${dark ? 'text-ink' : 'text-paper'}`}>
              {s.eyebrow && <p className="text-[11px] uppercase tracking-widest2 opacity-90">{s.eyebrow}</p>}
              {s.title && (idx === 0 ? <h1 className="mt-2 max-w-3xl font-display text-4xl leading-[1.05] sm:text-6xl lg:text-7xl">{s.title}</h1> : <h2 className="mt-2 max-w-3xl font-display text-4xl leading-[1.05] sm:text-6xl lg:text-7xl">{s.title}</h2>)}
              {s.subtitle && <p className="mt-3 max-w-md text-sm opacity-90 sm:text-base">{s.subtitle}</p>}
              {s.cta_label && s.cta_url && (
                <Link href={s.cta_url} tabIndex={idx === i ? 0 : -1} className={`mt-6 inline-block border-b pb-1 text-[12px] uppercase tracking-widest2 transition hover:opacity-60 ${dark ? 'border-ink' : 'border-paper'}`}>{s.cta_label}</Link>
              )}
            </div>
          </div>
        );
      })}
      {slides.length > 1 && (
        <div className="container-page absolute inset-x-0 bottom-4 flex justify-end gap-2 sm:bottom-6">
          {slides.map((s, idx) => (
            <button key={s.id} onClick={() => setI(idx)} aria-label={`Show slide ${idx + 1}`} aria-current={idx === i}
              className={`h-[3px] w-8 transition ${idx === i ? 'bg-paper' : 'bg-paper/40'}`} />
          ))}
        </div>
      )}
    </section>
  );
}
