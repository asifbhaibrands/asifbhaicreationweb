'use client';
import Link from 'next/link';

export default function GlobalRouteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
      <p className="eyebrow">Something went wrong</p>
      <h1 className="mt-3 font-display text-4xl sm:text-5xl">We hit a snag</h1>
      <p className="mt-4 max-w-md text-sm text-stone-600">An unexpected error occurred. Please try again, or come back in a moment.</p>
      <div className="mt-8 flex gap-3"><button onClick={reset} className="btn-primary">Try again</button><Link href="/" className="btn-outline">Home</Link></div>
    </main>
  );
}
