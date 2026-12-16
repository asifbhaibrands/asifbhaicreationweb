'use server';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createSupabaseServer } from '@/lib/supabase/server';
import { getAuth } from '@/lib/auth/guards';
import { rateLimit, clientIp } from '@/lib/rate-limit';
import { safeNext } from '@/lib/safe-redirect';
import type { ActionResult } from '@/lib/actions';

const loginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) });

export async function signOutAction(redirectTo = '/') {
  const supabase = await createSupabaseServer();
  await supabase.auth.signOut();
  redirect(safeNext(redirectTo));
}

/** Staff / owner sign-in. Customers are rejected here (they use /login). Generic errors prevent account enumeration. */
export async function adminLoginAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const parsed = loginSchema.safeParse({ email: formData.get('email'), password: formData.get('password') });
  if (!parsed.success) return { ok: false, error: 'Enter a valid email and password.' };
  const ip = await clientIp();
  if (!(await rateLimit(`admin-login:${ip}`, 10, 600)) || !(await rateLimit(`admin-login-e:${parsed.data.email}`, 8, 600))) {
    return { ok: false, error: 'Too many attempts. Please wait a few minutes and try again.' };
  }
  const supabase = await createSupabaseServer();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { ok: false, error: 'Incorrect email or password.' };

  const ctx = await getAuth();
  if (!ctx || ctx.role === 'customer') {
    await supabase.auth.signOut();
    return { ok: false, error: 'This account does not have admin access.' };
  }
  redirect(safeNext(String(formData.get('next') ?? ''), '/admin'));
}
