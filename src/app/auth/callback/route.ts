import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase/server';
import { safeNext } from '@/lib/safe-redirect';
import { siteUrl } from '@/lib/env';

/** PKCE code exchange (email confirmation links, OAuth). */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const next = safeNext(searchParams.get('next'));
  if (code) {
    const supabase = await createSupabaseServer();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${siteUrl()}${next}`);
  }
  return NextResponse.redirect(`${siteUrl()}/login?error=link_invalid`);
}
