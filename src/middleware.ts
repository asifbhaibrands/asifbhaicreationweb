import { NextResponse, type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';

/**
 * Session refresh + coarse route gates. This is only the first line of defence:
 * every admin page/action re-checks authorisation on the server (lib/auth/guards.ts).
 */
export async function middleware(request: NextRequest) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return NextResponse.next(); // allows `next build` without env

  const { response, user } = await updateSession(request);
  const { pathname } = request.nextUrl;

  const needsLogin = pathname.startsWith('/account') || pathname.startsWith('/checkout/pay');
  if (needsLogin && !user) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(url);
  }

  const isAdminArea = pathname.startsWith('/admin') && !pathname.startsWith('/admin/login');
  if (isAdminArea && !user) {
    const url = request.nextUrl.clone();
    url.pathname = '/admin/login';
    url.search = `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|brand/|seed/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|txt|xml)$).*)'],
};
