import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { serverEnv } from '@/lib/env';

let admin: SupabaseClient | null = null;

/**
 * SERVICE-ROLE client. Bypasses RLS. Only import from server code and ONLY after you have authorised the caller
 * (see lib/auth/guards.ts). Never pass its results straight to the browser without selecting the fields you intend.
 */
export function createSupabaseAdmin(): SupabaseClient {
  if (!admin) {
    admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serverEnv().SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
    });
  }
  return admin;
}
