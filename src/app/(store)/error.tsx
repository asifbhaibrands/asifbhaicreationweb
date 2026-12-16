'use client';
import Link from 'next/link';

export default function StoreError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="container-page flex min-h-[50vh] flex-col items-center justify-center text-center">
      <h1 className="font-display text-4xl">Something went wrong</h1>
      <p className="mt-3 max-w-md text-sm text-stone-600">We could not load this page. Please try again.</p>
      <div className="mt-8 flex gap-3"><button onClick={reset} className="btn-primary">Try again</button><Link href="/shop" className="btn-outline">Shop all</Link></div>
    </div>
  );
}
