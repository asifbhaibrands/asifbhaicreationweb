'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { Banner } from '@/lib/types';

export type HeroSlide = Pick<Banner, 'id' | 'eyebrow' | 'title' | 'subtitle' | 'cta_label' | 'cta_url'>;

const BUTTON = 'btn w-full focus-visible:outline-paper sm:w-auto sm:min-w-[13rem]';

/** Typographic hero on solid black (no imagery). Cross-fades if several hero banners exist. */
export function HeroBanners({ slides, secondary }: { slides: HeroSlide[]; secondary?: { label: string; href: string } }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (slides.length < 2 || paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setI((n) => (n + 1) % slides.length), 6500);
    return () => clearInterval(t);
  }, [slides.length, paused]);
  const active = i < slides.length ? i : 0;

  return (
    <section aria-roledescription={slides.length > 1 ? 'carousel' : undefined} aria-label="Featured" className="relative w-full bg-black text-paper"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      {/* slides share one grid cell, so the section is as tall as the longest one and nothing is clipped */}
      <div className="grid min-h-[30rem] sm:min-h-[34rem] lg:min-h-[min(72vh,44rem)]">
        {slides.map((s, idx) => {
          const Title = idx === 0 ? 'h1' : 'h2';
          const on = idx === active;
          return (
            <div key={s.id} inert={!on} className={`container-page flex flex-col items-center justify-center py-20 text-center transition-opacity duration-1000 [grid-area:1/1] ${on ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
              {s.eyebrow && <p className="mb-5 text-[11px] uppercase tracking-widest2 text-stone-300">{s.eyebrow}</p>}
              {s.title && <Title className="max-w-4xl text-balance font-display text-[2.6rem] leading-[1.08] sm:text-6xl lg:text-7xl">{s.title}</Title>}
              {s.subtitle && <p className="mt-6 max-w-md text-balance text-sm leading-relaxed text-stone-300 sm:text-base">{s.subtitle}</p>}
              {((s.cta_label && s.cta_url) || secondary) && (
                <div className="mt-10 flex w-full max-w-xs flex-col items-center justify-center gap-3 sm:max-w-none sm:flex-row">
                  {s.cta_label && s.cta_url && <Link href={s.cta_url} className={`${BUTTON} border-paper bg-paper text-ink hover:bg-transparent hover:text-paper`}>{s.cta_label}</Link>}
                  {secondary && <Link href={secondary.href} className={`${BUTTON} border-stone-500 text-paper hover:border-paper`}>{secondary.label}</Link>}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {slides.length > 1 && (
        <div className="absolute inset-x-0 bottom-6 flex justify-center gap-2">
          {slides.map((s, idx) => (
            <button key={s.id} onClick={() => setI(idx)} aria-label={`Show slide ${idx + 1}`} aria-current={idx === active}
              className="py-3 focus-visible:outline-paper"><span className={`block h-px w-8 ${idx === active ? 'bg-paper' : 'bg-paper/30'}`} /></button>
          ))}
        </div>
      )}
    </section>
  );
}
