import { z } from 'zod';

/**
 * Environment validation.
 *  - PUBLIC variables (NEXT_PUBLIC_*) are inlined into browser code.
 *  - SERVER variables must never be imported from a Client Component. `serverEnv()` is guarded by `server-only`
 *    via the modules that call it (see lib/supabase/admin.ts, lib/cloudinary.ts, lib/ai/*).
 */

const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  NEXT_PUBLIC_SITE_URL: z.string().url().default('http://localhost:3000'),
  NEXT_PUBLIC_GA_ID: z.string().optional(),
});

// NOTE: process.env.X must be referenced literally for Next.js to inline NEXT_PUBLIC_ values in the browser bundle.
export function publicEnv() {
  return publicSchema.parse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || undefined,
    NEXT_PUBLIC_GA_ID: process.env.NEXT_PUBLIC_GA_ID || undefined,
  });
}

const serverSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
});
export function serverEnv() {
  return serverSchema.parse({ SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY });
}

/** Optional integrations: return null when not configured so the UI can degrade gracefully. */
export function cloudinaryEnv() {
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env;
  if (!cloud || !key || !secret) return null;
  return { cloudName: cloud, apiKey: key, apiSecret: secret };
}

export function aiEnv() {
  const { AI_API_KEY, AI_PROVIDER, AI_MODEL, AI_BASE_URL } = process.env;
  if (!AI_API_KEY) return null;
  return { apiKey: AI_API_KEY, provider: AI_PROVIDER || 'openai-compatible', model: AI_MODEL || '', baseUrl: AI_BASE_URL || '' };
}

export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
