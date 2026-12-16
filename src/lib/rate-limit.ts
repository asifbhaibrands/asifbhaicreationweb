import 'server-only';
import { headers } from 'next/headers';
import { createSupabaseAdmin } from '@/lib/supabase/admin';

/** Client IP as seen by Vercel / reverse proxy. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown';
}

/**
 * Database-backed fixed-window rate limiter (works across serverless instances).
 * Returns true when the call is ALLOWED. Fails open if the database call itself errors,
 * so a limiter outage never takes checkout down - but it is logged.
 */
export async function rateLimit(key: string, max: number, windowSeconds: number): Promise<boolean> {
  try {
    const { data, error } = await createSupabaseAdmin().rpc('consume_rate_limit', {
      p_key: key, p_window_seconds: windowSeconds, p_max: max,
    });
    if (error) throw error;
    return data === true;
  } catch (e) {
    console.error('[rate-limit] error', e);
    return true;
  }
}
