import 'server-only';
import { createClient } from '@supabase/supabase-js';

/**
 * Anonymous, cookie-less client for PUBLIC catalogue reads. Because it does not touch cookies,
 * pages that use it can be statically rendered / cached (ISR). RLS still applies (anon role).
 */
export function createSupabasePublic() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, next: { revalidate: 60, tags: ['catalog'] } }) },
  });
}
