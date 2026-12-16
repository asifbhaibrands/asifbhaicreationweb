import { notFound } from 'next/navigation';
import { getSettings, getContent } from '@/lib/settings';
import { getProductBySlug, getRelatedProducts, getReviews, getCategories } from '@/lib/data/catalog';
import { absoluteUrl, buildMetadata, jsonLd } from '@/lib/seo';
import { optimizeImage } from '@/lib/image';
import { formatDate } from '@/lib/format';
import { ProductView, type PVProduct } from '@/components/store/product-view';
import { Breadcrumbs, Section } from '@/components/store/section';
import { ProductGrid } from '@/components/store/product-card';
import { ReviewForm } from '@/components/store/review-form';

export const revalidate = 60;
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  const p = await getProductBySlug((await params).slug);
  if (!p) return { title: 'Product not found', robots: { index: false } };
  const desc = p.seo_description || p.description?.replace(/\s+/g, ' ').slice(0, 160);
  return buildMetadata({ title: p.seo_title || p.name, description: desc, path: `/product/${p.slug}`, image: p.product_images[0]?.url });
}

const Stars = ({ n }: { n: number }) => <span aria-label={`${n} out of 5 stars`} className="tracking-widest">{'★'.repeat(n)}{'☆'.repeat(5 - n)}</span>;

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const p = await getProductBySlug(slug);
  if (!p) notFound();
  const [s, related, reviews, sizeGuideDefault, cats] = await Promise.all([
    getSettings(), getRelatedProducts(p), getReviews(p.id), getContent<{ body?: string }>('size_guide'), getCategories(),
  ]);
  const money = { currency: s.store.currency, locale: s.store.currency_locale, display: s.store.currency_display };
  const cat = p.categories;
  const parent = cat?.parent_id ? cats.find((c) => c.id === cat.parent_id) : null;
  const crumbs = [{ name: 'Home', href: '/' }, { name: 'Shop', href: '/shop' },
    ...(parent ? [{ name: parent.name, href: `/category/${parent.slug}` }] : []),
    ...(cat ? [{ name: cat.name, href: `/category/${cat.slug}` }] : []), { name: p.name }];

  const view: PVProduct = {
    id: p.id, name: p.name, sku: p.sku, base_price: Number(p.base_price), sale_price: p.sale_price != null ? Number(p.sale_price) : null,
    description: p.description, details: p.details, sizeGuide: p.size_guide || sizeGuideDefault?.body || null,
    images: p.product_images.map((i) => ({ url: i.url, alt: i.alt_text, color: i.color })),
    variants: p.product_variants.map((v) => ({ id: v.id, sku: v.sku, size: v.size, color: v.color, color_hex: v.color_hex, price_override: v.price_override != null ? Number(v.price_override) : null, stock: v.stock_quantity, low: v.low_stock_threshold })),
    shipping: s.policies.shipping, returns: s.policies.returns,
  };

  const inStock = p.product_variants.some((v) => v.stock_quantity > 0);
  const price = Number(p.sale_price ?? p.base_price);
  const productLd = {
    '@context': 'https://schema.org', '@type': 'Product', name: p.name,
    description: (p.description ?? '').replace(/\s+/g, ' ').slice(0, 500) || p.name,
    sku: p.sku ?? p.product_variants[0]?.sku, url: absoluteUrl(`/product/${p.slug}`),
    image: p.product_images.slice(0, 6).map((i) => absoluteUrl(optimizeImage(i.url, { width: 1200 }))),
    brand: { '@type': 'Brand', name: s.general.business_name },
    ...(cat && { category: cat.name }),
    offers: {
      '@type': 'Offer', url: absoluteUrl(`/product/${p.slug}`), priceCurrency: s.store.currency, price: price.toFixed(2),
      availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', itemCondition: 'https://schema.org/NewCondition',
    },
    ...(p.rating_count > 0 && { aggregateRating: { '@type': 'AggregateRating', ratingValue: Number(p.rating_avg), reviewCount: p.rating_count } }),
  };
  const crumbLd = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: absoluteUrl(c.href ?? `/product/${p.slug}`) })),
  };

  return (
    <>
      <div className="container-page pt-6 sm:pt-8">
        <Breadcrumbs items={crumbs} />
        <div className="mt-5"><ProductView p={view} /></div>
      </div>

      <section className="container-page mt-20" aria-labelledby="reviews-h">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <h2 id="reviews-h" className="font-display text-3xl">Reviews</h2>
            {p.rating_count > 0 && <p className="mt-2 text-sm"><Stars n={Math.round(Number(p.rating_avg))} /> <span className="text-stone-500">{Number(p.rating_avg).toFixed(1)} · {p.rating_count} review{p.rating_count > 1 ? 's' : ''}</span></p>}
            <div className="mt-6"><h3 className="eyebrow mb-3 !text-ink">Write a review</h3><ReviewForm productId={p.id} path={`/product/${p.slug}`} /></div>
          </div>
          <div>
            {reviews.length === 0 ? <p className="text-sm text-stone-500">No reviews yet. Be the first to share your thoughts.</p> : (
              <ul className="divide-y divide-stone-200">
                {reviews.map((r) => (
                  <li key={r.id} className="py-5 first:pt-0">
                    <p className="text-sm"><Stars n={r.rating} /></p>
                    {r.title && <p className="mt-1 font-medium">{r.title}</p>}
                    {r.body && <p className="mt-1 whitespace-pre-line text-sm text-stone-600">{r.body}</p>}
                    <p className="mt-2 text-xs text-stone-400">{r.author_name} · {formatDate(r.created_at)}{r.is_verified_purchase ? ' · Verified purchase' : ''}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {related.length > 0 && <Section title="You may also like"><ProductGrid products={related} money={money} /></Section>}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(productLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(crumbLd) }} />
    </>
  );
}
