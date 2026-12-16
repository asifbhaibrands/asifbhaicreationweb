import Link from 'next/link';
import type { ReactNode } from 'react';

export function Section({ title, subtitle, href, hrefLabel = 'View all', children, className = '' }: { title: string; subtitle?: string; href?: string; hrefLabel?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`container-page mt-16 sm:mt-24 ${className}`}>
      <div className="mb-6 flex items-end justify-between gap-4 sm:mb-8">
        <div>
          <h2 className="font-display text-3xl sm:text-4xl">{title}</h2>
          {subtitle && <p className="mt-1.5 max-w-xl text-sm text-stone-500">{subtitle}</p>}
        </div>
        {href && <Link href={href} className="shrink-0 text-[12px] uppercase tracking-wider2 link-underline">{hrefLabel}</Link>}
      </div>
      {children}
    </section>
  );
}

export function Breadcrumbs({ items }: { items: { name: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-[11px] uppercase tracking-wider2 text-stone-500">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {items.map((it, i) => (
          <li key={i} className="flex items-center gap-2">
            {it.href ? <Link href={it.href} className="hover:text-ink">{it.name}</Link> : <span aria-current="page" className="text-ink">{it.name}</span>}
            {i < items.length - 1 && <span aria-hidden>/</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
