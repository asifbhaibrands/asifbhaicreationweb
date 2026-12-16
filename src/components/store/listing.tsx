import { Suspense, type ReactNode } from 'react';
import { ShopFilters } from './shop-filters';
import { ProductGrid } from './product-card';
import { Pagination } from './pagination';
import { Breadcrumbs } from './section';
import { EmptyState } from '@/components/ui/feedback';
import type { ProductCardData } from '@/lib/data/catalog';
import type { Money } from './providers';
import Link from 'next/link';

export function Listing({ h1, intro, crumbs, products, total, page, pages, basePath, params, facets, money, heading, empty }: {
  h1: string; intro?: string | null; crumbs: { name: string; href?: string }[]; products: ProductCardData[]; total: number; page: number; pages: number;
  basePath: string; params: Record<string, string | undefined>; facets: { sizes: string[]; colors: { name: string; hex: string | null }[]; minPrice: number; maxPrice: number };
  money: Money; heading?: ReactNode; empty?: string;
}) {
  return (
    <div className="container-page pb-4 pt-6 sm:pt-8">
      <Breadcrumbs items={crumbs} />
      <header className="mb-6 mt-4 sm:mb-8">
        <h1 className="font-display text-4xl sm:text-5xl">{h1}</h1>
        {intro && <p className="mt-3 max-w-2xl text-sm text-stone-600">{intro}</p>}
        {heading}
      </header>
      <div className="lg:grid lg:grid-cols-[240px_1fr] lg:gap-x-8">
        <Suspense fallback={<div className="h-12" />}>
          <ShopFilters facets={facets} total={total} currency={money.currency} />
        </Suspense>
        <div className="pt-6">
          {products.length ? (
            <>
              <ProductGrid products={products} money={money} priorityFirst={4} />
              <Pagination page={page} pages={pages} basePath={basePath} params={params} />
            </>
          ) : (
            <EmptyState title="No products found" body={empty ?? 'Try removing a filter, or browse the full collection.'} action={<Link href="/shop" className="btn-outline">Shop all</Link>} />
          )}
        </div>
      </div>
    </div>
  );
}

export function paramsForLinks(raw: { size: string[]; color: string[]; min?: string; max?: string; sort: string; q?: string }) {
  return { size: raw.size.join(',') || undefined, color: raw.color.join(',') || undefined, min: raw.min, max: raw.max, sort: raw.sort === 'newest' ? undefined : raw.sort, q: raw.q };
}
