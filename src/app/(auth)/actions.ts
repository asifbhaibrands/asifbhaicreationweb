'use server';
import { redirect } from 'next/navigation';
import { createSupabaseServer } from '@/lib/supabase/server';
import { getAuth } from '@/lib/auth/guards';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { safeNext } from '@/lib/safe-redirect';
import { siteUrl } from '@/lib/env';
import { forgotSchema, loginSchema, registerSchema, resetSchema } from '@/lib/validation/auth';

export interface AuthState { ok?: boolean; error?: string; message?: string; fieldErrors?: Record<string, string[] | undefined> }

const first = (e: { flatten: () => { fieldErrors: Record<string, string[] | undefined> } }): AuthState => ({
  error: 'Please check the highlighted fields.', fieldErrors: e.flatten().fieldErrors,
});

export async function loginAction(_p: AuthState | null, fd: FormData): Promise<AuthState> {
  const parsed = loginSchema.safeParse({ email: fd.get('email'), password: fd.get('password') });
  if (!parsed.success) return first(parsed.error);
  const ip = await clientIp();
  if (!(await rateLimit(`login:${ip}`, 15, 600)) || !(await rateLimit(`login-e:${parsed.data.email}`, 8, 600))) {
    return { error: 'Too many attempts. Please wait a few minutes and try again.' };
  }
  const sb = await createSupabaseServer();
  const { error } = await sb.auth.signInWithPassword(parsed.data);
  if (error) {
    return { error: /confirm/i.test(error.message) ? 'Please confirm your email address first - check your inbox.' : 'Incorrect email or password.' };
  }
  redirect(safeNext(String(fd.get('next') ?? ''), '/account'));
}

export async function registerAction(_p: AuthState | null, fd: FormData): Promise<AuthState> {
  const parsed = registerSchema.safeParse({
    full_name: fd.get('full_name'), email: fd.get('email'), phone: fd.get('phone') ?? '', password: fd.get('password'), confirm: fd.get('confirm'),
  });
  if (!parsed.success) return first(parsed.error);
  const ip = await clientIp();
  if (!(await rateLimit(`register:${ip}`, 6, 3600))) return { error: 'Too many attempts. Please try again later.' };
  const sb = await createSupabaseServer();
  const d = parsed.data;
  const { data, error } = await sb.auth.signUp({
    email: d.email, password: d.password,
    options: { data: { full_name: d.full_name, phone: d.phone ?? '' }, emailRedirectTo: `${siteUrl()}/auth/callback?next=/account` },
  });
  if (error) {
    if (/password/i.test(error.message)) return { error: 'Please choose a stronger password.' };
    return { error: 'We could not create your account. Please try again.' };
  }
  if (data.session) redirect('/account');
  // Same message whether or not the email already exists (no account enumeration).
  return { ok: true, message: 'Almost there. Check your inbox and follow the link to confirm your email, then sign in.' };
}

export async function forgotPasswordAction(_p: AuthState | null, fd: FormData): Promise<AuthState> {
  const parsed = forgotSchema.safeParse({ email: fd.get('email') });
  if (!parsed.success) return first(parsed.error);
  const ip = await clientIp();
  if (!(await rateLimit(`forgot:${ip}`, 5, 3600)) || !(await rateLimit(`forgot-e:${parsed.data.email}`, 3, 3600))) {
    return { error: 'Too many requests. Please try again later.' };
  }
  const sb = await createSupabaseServer();
  await sb.auth.resetPasswordForEmail(parsed.data.email, { redirectTo: `${siteUrl()}/auth/callback?next=/reset-password` });
  return { ok: true, message: 'If an account exists for that email, a reset link is on its way.' };
}

export async function resetPasswordAction(_p: AuthState | null, fd: FormData): Promise<AuthState> {
  const parsed = resetSchema.safeParse({ password: fd.get('password'), confirm: fd.get('confirm') });
  if (!parsed.success) return first(parsed.error);
  const ctx = await getAuth();
  if (!ctx || ctx.isAnonymous) return { error: 'Your reset link has expired. Please request a new one.' };
  const sb = await createSupabaseServer();
  const { error } = await sb.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: 'We could not update your password. Please request a new link.' };
  redirect(ctx.role === 'customer' ? '/account' : '/admin');
}
