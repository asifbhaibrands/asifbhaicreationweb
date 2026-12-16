import { NextResponse } from 'next/server';
import { getAuth } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

/** Lightweight "who am I" for client components (keeps storefront pages statically cacheable). */
export async function GET() {
  const ctx = await getAuth();
  const signedIn = !!ctx && !ctx.isAnonymous;
  return NextResponse.json(
    { signedIn, role: signedIn ? ctx!.role : null, name: signedIn ? ctx!.fullName ?? ctx!.email : null, email: signedIn ? ctx!.email : null },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
