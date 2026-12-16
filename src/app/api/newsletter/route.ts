import { NextResponse } from 'next/server';
import { newsletterSchema } from '@/lib/validation/newsletter';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { clientIp, rateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** POST { email, source? } - idempotent subscribe. Always answers the same for new/existing emails (no enumeration). */
export async function POST(req: Request) {
  const parsed = newsletterSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid email' }, { status: 400 });
  const ip = await clientIp();
  if (!(await rateLimit(`newsletter:${ip}`, 5, 600))) {
    return NextResponse.json({ ok: false, error: 'Too many attempts. Please try again later.' }, { status: 429 });
  }
  const { error } = await createSupabaseAdmin()
    .from('newsletter_subscribers')
    .insert({ email: parsed.data.email, source: parsed.data.source ?? 'website' });
  // unique index is on lower(email): a duplicate surfaces as 23505 which we treat as success
  if (error && error.code !== '23505') {
    console.error('[newsletter]', error.message);
    return NextResponse.json({ ok: false, error: 'Could not subscribe right now.' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
