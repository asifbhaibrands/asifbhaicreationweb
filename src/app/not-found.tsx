import Link from 'next/link';

export const metadata = { title: 'Page not found', robots: { index: false, follow: false } };

export default function NotFound() {
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
      <p className="eyebrow">Error 404</p>
      <h1 className="mt-3 font-display text-5xl sm:text-6xl">Page not found</h1>
      <p className="mt-4 max-w-md text-sm text-stone-600">The page you are looking for may have moved or no longer exists.</p>
      <div className="mt-8 flex gap-3"><Link href="/" className="btn-primary">Home</Link><Link href="/shop" className="btn-outline">Shop all</Link></div>
    </main>
  );
}
