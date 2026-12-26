import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { serverEnv } from '@/lib/env';
import { cleanEnvValue, inspectServiceKey, type KeyReport } from './key-check';

let admin: SupabaseClient | null = null;

export function serviceKeyReport(): KeyReport {
  return inspectServiceKey(serverEnv().SUPABASE_SERVICE_ROLE_KEY, process.env.NEXT_PUBLIC_SUPABASE_URL!);
}

/**
 * SERVICE-ROLE client. Bypasses RLS. Only import from server code and ONLY after you have authorised the caller
 * (see lib/auth/guards.ts). Never pass its results straight to the browser without selecting the fields you intend.
 */
export function createSupabaseAdmin(): SupabaseClient {
  if (!admin) {
    const report = serviceKeyReport();
    if (report.problem) console.error('[supabase-admin] SUPABASE_SERVICE_ROLE_KEY is misconfigured', report);
    admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, cleanEnvValue(serverEnv().SUPABASE_SERVICE_ROLE_KEY), {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
    });
  }
  return admin;
}
