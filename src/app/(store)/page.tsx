import Link from 'next/link';
import { getSettings, getContent } from '@/lib/settings';
import { getBanners, getCategories, getCollections, getHomeProducts, listProducts } from '@/lib/data/catalog';
import { buildMetadata } from '@/lib/seo';
import { HeroBanners } from '@/components/store/hero-banners';
import { Section } from '@/components/store/section';
import { ProductGrid } from '@/components/store/product-card';
import { SmartImage } from '@/components/ui/smart-image';
import { BannerPicture } from '@/components/store/banner-picture';
import { NewsletterForm } from '@/components/store/newsletter-form';

export const revalidate = 60;

// Used only while the owner has not written their own text in Admin.
const SEEDED_DESCRIPTION = 'Considered clothing for women, from everyday pieces to bridal commissions.';
const HOME_DESCRIPTION = 'Pakistani women\u2019s clothing from Asif Bhai Creation, from everyday pieces to bridal commissions. Shop the boutique online.';
const defaultAbout = (brand: string) => [
  `${brand} is a boutique for Pakistani women\u2019s clothing, with pieces ranging from everyday wear to bridal commissions.`,
  'Browse the shop to see what is currently available. Each product has its own page with its price and options, so you can choose a piece and add it to your bag online.',
  'For a question about sizing, an existing order or a bridal commission, contact the boutique before you buy.',
].join('\n\n');

export async function generateMetadata() {
  const s = await getSettings();
  const custom = s.seo.default_description?.trim();
  const description = custom && custom !== SEEDED_DESCRIPTION ? custom : HOME_DESCRIPTION;
  const meta = await buildMetadata({ title: s.seo.default_title, description, path: '/' });
  // absolute: the root layout's "%s | Asif Bhai Creation" template would repeat the brand name
  return { ...meta, title: { absolute: s.seo.default_title } };
}

interface HomeSections {
  new_arrivals_title?: string; new_arrivals_subtitle?: string; best_sellers_title?: string; best_sellers_subtitle?: string;
  collections_title?: string; categories_title?: string; editorial_title?: string; editorial_body?: string; social_title?: string;
}

export default async function HomePage() {
  const [s, heroes, promos, editorials, categories, allCollections, newIn, bestAll, sec, newsletter] = await Promise.all([
    getSettings(), getBanners('hero'), getBanners('promo'), getBanners('editorial'), getCategories(), getCollections(),
    getHomeProducts('new', 8), getHomeProducts('best', 12), getContent<HomeSections>('home.sections'), getContent<{ enabled?: boolean; headline?: string; body?: string }>('newsletter'),
  ]);
  const money = { currency: s.store.currency, locale: s.store.currency_locale, display: s.store.currency_display };
  const brand = s.general.business_name;
  const topCats = categories.filter((c) => !c.parent_id);
  // featured collections first choice; if none is marked featured, show the visible ones
  const featured = allCollections.filter((c) => c.is_featured);
  const collections = featured.length ? featured : allCollections;
  // a product already listed under New Arrivals is not repeated under Best Sellers
  const newIds = new Set(newIn.map((p) => p.id));
  const best = bestAll.filter((p) => !newIds.has(p.id)).slice(0, 4);
  // nothing flagged new or best seller: show the latest published products instead of none
  const latest = newIn.length || best.length ? [] : (await listProducts({ pageSize: 8 })).products;
  const hasEditorial = editorials.length > 0 || !!sec?.editorial_body;
  // text fields only: banner images are deliberately never sent to the hero
  const heroSlides = heroes.filter((h) => h.title).map(({ id, eyebrow, title, subtitle, cta_label, cta_url }) => ({ id, eyebrow, title, subtitle, cta_label, cta_url }));
  const social = [['Instagram', s.social.instagram], ['Facebook', s.social.facebook], ['TikTok', s.social.tiktok], ['Pinterest', s.social.pinterest], ['YouTube', s.social.youtube]].filter(([, u]) => u);

  return (
    <>
      {heroSlides.length > 0 ? (
        <HeroBanners slides={heroSlides} />
      ) : (
        // Brand fallback shown until the owner adds hero text in Admin > Banners
        <HeroBanners
          slides={[{ id: 'brand', eyebrow: null, title: `Women\u2019s clothing by ${brand}`, subtitle: s.general.description || null, cta_label: 'Shop now', cta_url: '/shop' }]}
          secondary={{ label: 'View collections', href: '/collections' }}
        />
      )}

      {topCats.length > 0 && (
        <Section title={sec?.categories_title || 'Shop by category'}>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 lg:gap-5">
            {topCats.slice(0, 8).map((c) => (
              <li key={c.id}>
                <Link href={`/category/${c.slug}`} className="group relative block aspect-[4/5] overflow-hidden bg-stone-100">
                  <SmartImage src={c.image_url} alt={c.image_alt || c.name} fill sizes="(min-width:1024px) 25vw, 50vw" className="object-cover transition duration-700 group-hover:scale-105" />
                  <div className="absolute inset-0 bg-gradient-to-t from-ink/55 to-transparent" />
                  <span className="absolute inset-x-0 bottom-0 p-4 text-[12px] uppercase tracking-widest2 text-paper sm:p-5">{c.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {newIn.length > 0 && (
        <Section title={sec?.new_arrivals_title || 'New Arrivals'} subtitle={sec?.new_arrivals_subtitle} href="/new-arrivals">
          <ProductGrid products={newIn} money={money} />
        </Section>
      )}

      {promos.length > 0 && (
        <section className={`container-page mt-16 grid gap-3 sm:mt-24 lg:gap-5 ${promos.length > 1 ? 'md:grid-cols-2' : ''}`} aria-label="Promotions">
          {promos.slice(0, 2).map((b) => (
            <div key={b.id} className="relative aspect-[4/5] overflow-hidden bg-stone-100 sm:aspect-[5/4]">
              {b.image_url && <BannerPicture src={b.image_url} mobileSrc={b.mobile_image_url} alt={b.image_alt || b.title || ''} />}
              <div className="absolute inset-0 bg-gradient-to-t from-ink/55 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 text-paper sm:p-10">
                {b.eyebrow && <p className="text-[11px] uppercase tracking-widest2">{b.eyebrow}</p>}
                {b.title && <h2 className="mt-2 font-display text-3xl sm:text-4xl">{b.title}</h2>}
                {b.subtitle && <p className="mt-2 max-w-sm text-sm">{b.subtitle}</p>}
                {b.cta_label && b.cta_url && <Link href={b.cta_url} className="mt-5 inline-block border-b border-paper pb-1 text-[12px] uppercase tracking-widest2 hover:opacity-60">{b.cta_label}</Link>}
              </div>
            </div>
          ))}
        </section>
      )}

      {collections.length > 0 && (
        <Section title={sec?.collections_title || 'Collections'} href="/collections">
          <ul className="grid gap-3 md:grid-cols-2 lg:gap-5">
            {collections.slice(0, 4).map((c, i) => (
              <li key={c.id} className={i === 0 && collections.length % 2 === 1 ? 'md:col-span-2' : ''}>
                <Link href={`/collection/${c.slug}`} className={`group relative block overflow-hidden bg-stone-100 ${i === 0 && collections.length % 2 === 1 ? 'aspect-[4/3] md:aspect-[21/9]' : 'aspect-[4/3]'}`}>
                  <SmartImage src={c.banner_url} alt={c.banner_alt || c.name} fill sizes="(min-width:768px) 50vw, 100vw" className="object-cover transition duration-700 group-hover:scale-105" />
                  <div className="absolute inset-0 bg-gradient-to-t from-ink/55 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-6 text-paper sm:p-8">
                    <h3 className="font-display text-3xl">{c.name}</h3>
                    <span className="mt-2 inline-block border-b border-paper pb-0.5 text-[11px] uppercase tracking-widest2">Discover</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {best.length > 0 && (
        <Section title={sec?.best_sellers_title || 'Best Sellers'} subtitle={sec?.best_sellers_subtitle} href="/best-sellers">
          <ProductGrid products={best} money={money} />
        </Section>
      )}

      {latest.length > 0 && (
        <Section title="Shop the collection" href="/shop">
          <ProductGrid products={latest} money={money} />
        </Section>
      )}

      {!hasEditorial && (
        <section className="container-page mt-16 sm:mt-24" aria-label="About the boutique">
          <div className="md:mx-auto md:max-w-2xl md:text-center">
            <p className="eyebrow">Our boutique</p>
            <h2 className="mt-3 font-display text-4xl leading-tight sm:text-5xl">About {brand}</h2>
            <p className="mt-5 whitespace-pre-line text-stone-600">{defaultAbout(brand)}</p>
            <div className="mt-8 flex flex-wrap gap-3 md:justify-center">
              <Link href="/shop" className="btn-outline">Shop all pieces</Link>
              <Link href="/contact" className="btn-outline">Contact the boutique</Link>
              <Link href="/about" className="btn-outline">About us</Link>
            </div>
          </div>
        </section>
      )}

      {hasEditorial && (
        <section className="container-page mt-16 sm:mt-24" aria-label="Editorial">
          <div className="grid items-center gap-8 md:grid-cols-2 lg:gap-16">
            {editorials[0]?.image_url && (
              <div className="relative aspect-[4/5] overflow-hidden bg-stone-100">
                <BannerPicture src={editorials[0].image_url} mobileSrc={editorials[0].mobile_image_url} alt={editorials[0].image_alt || editorials[0].title || ''} />
              </div>
            )}
            <div className={editorials[0]?.image_url ? '' : 'md:col-span-2 md:mx-auto md:max-w-2xl md:text-center'}>
              <p className="eyebrow">{editorials[0]?.eyebrow || 'The edit'}</p>
              <h2 className="mt-3 font-display text-4xl leading-tight sm:text-5xl">{editorials[0]?.title || sec?.editorial_title || 'The Edit'}</h2>
              {(editorials[0]?.subtitle || sec?.editorial_body) && <p className="mt-5 max-w-md whitespace-pre-line text-stone-600 md:mx-0">{editorials[0]?.subtitle || sec?.editorial_body}</p>}
              {editorials[0]?.cta_label && editorials[0].cta_url && <Link href={editorials[0].cta_url} className="btn-outline mt-8">{editorials[0].cta_label}</Link>}
            </div>
          </div>
        </section>
      )}

      {newsletter?.enabled !== false && (
        <section className="container-page mt-16 sm:mt-24" aria-label="Newsletter">
          <div className="bg-stone-50 px-6 py-14 text-center sm:py-20">
            <h2 className="font-display text-3xl sm:text-4xl">{newsletter?.headline || 'Join our newsletter'}</h2>
            {newsletter?.body && <p className="mx-auto mt-3 max-w-md text-sm text-stone-500">{newsletter.body}</p>}
            <div className="mx-auto mt-8 flex max-w-md justify-center"><NewsletterForm source="home" /></div>
          </div>
        </section>
      )}

      {social.length > 0 && (
        <section className="container-page mt-16 text-center sm:mt-24" aria-label="Social media">
          <h2 className="font-display text-3xl sm:text-4xl">{sec?.social_title || 'Follow us'}</h2>
          <ul className="mt-6 flex flex-wrap justify-center gap-3">
            {social.map(([label, url]) => <li key={label}><a href={url} target="_blank" rel="noopener noreferrer" className="btn-outline btn-sm">{label}</a></li>)}
          </ul>
        </section>
      )}

      {!newIn.length && !best.length && !latest.length && !topCats.length && (
        <section className="container-page mt-16 text-center">
          <p className="font-display text-2xl">Our collection is being prepared.</p>
          <p className="mt-2 text-sm text-stone-500">Please check back soon.</p>
        </section>
      )}
    </>
  );
}
