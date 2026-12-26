'use server';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createSupabaseServer } from '@/lib/supabase/server';
import { getAuth } from '@/lib/auth/guards';
import { serviceKeyReport } from '@/lib/supabase/admin';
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
    // Server-side diagnostics only (Vercel > Logs, search "[admin-login]"). No passwords, keys or tokens.
    console.warn('[admin-login] rejected', {
      userId: ctx?.userId ?? null,
      session: ctx ? 'ok' : 'not readable after sign-in',
      roleStatus: ctx?.roleStatus ?? null,
      serviceKey: serviceKeyReport(),
    });
    // 'local' ends only this attempt; the default would also sign the account out on every other device.
    await supabase.auth.signOut({ scope: 'local' });
    if (!ctx) return { ok: false, error: 'Your session could not be saved. Please allow cookies and try again.' };
    if (ctx.roleStatus === 'lookup_failed') {
      return { ok: false, error: 'Your password is correct, but the server could not check your access because of a configuration problem. See the server logs.' };
    }
    return { ok: false, error: 'This account does not have admin access.' };
  }
  redirect(safeNext(String(formData.get('next') ?? ''), '/admin'));
}
