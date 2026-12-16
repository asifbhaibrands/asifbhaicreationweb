import Link from 'next/link';
import { getCollections } from '@/lib/data/catalog';
import { buildMetadata } from '@/lib/seo';
import { Breadcrumbs } from '@/components/store/section';
import { SmartImage } from '@/components/ui/smart-image';
import { EmptyState } from '@/components/ui/feedback';

export const revalidate = 60;
export const generateMetadata = () => buildMetadata({ title: 'Collections', description: 'Explore our curated collections.', path: '/collections' });

export default async function CollectionsPage() {
  const collections = await getCollections();
  return (
    <div className="container-page pt-6 sm:pt-8">
      <Breadcrumbs items={[{ name: 'Home', href: '/' }, { name: 'Collections' }]} />
      <h1 className="mb-8 mt-4 font-display text-4xl sm:text-5xl">Collections</h1>
      {collections.length === 0 ? <EmptyState title="No collections yet" body="Our collections will appear here soon." action={<Link href="/shop" className="btn-outline">Shop all</Link>} /> : (
        <ul className="grid gap-3 md:grid-cols-2 lg:gap-5">
          {collections.map((c, i) => (
            <li key={c.id}>
              <Link href={`/collection/${c.slug}`} className="group relative block aspect-[4/3] overflow-hidden bg-stone-100">
                <SmartImage src={c.banner_url} alt={c.banner_alt || c.name} fill sizes="(min-width:768px) 50vw, 100vw" priority={i < 2} className="object-cover transition duration-700 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/55 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-6 text-paper sm:p-8">
                  <h2 className="font-display text-3xl">{c.name}</h2>
                  {c.description && <p className="mt-1 line-clamp-2 max-w-md text-sm opacity-90">{c.description}</p>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
