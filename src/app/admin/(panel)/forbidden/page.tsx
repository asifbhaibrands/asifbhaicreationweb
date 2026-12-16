import Link from 'next/link';

export default function Forbidden() {
  return (
    <div className="mx-auto max-w-md py-24 text-center">
      <h1 className="font-display text-3xl">No access</h1>
      <p className="mt-3 text-sm text-stone-500">Your account does not have permission to open this section. Ask the owner to update your role if you need it.</p>
      <Link href="/admin" className="btn-outline mt-8">Back to dashboard</Link>
    </div>
  );
}
