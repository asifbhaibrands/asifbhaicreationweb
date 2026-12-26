import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createSupabaseServer } from '@/lib/supabase/server';
import { createSupabaseAdmin, serviceKeyReport } from '@/lib/supabase/admin';
import { PERMISSIONS, isPermission, type Permission } from './permissions';

export type AppRole = 'owner' | 'staff' | 'customer';

export interface AuthContext {
  userId: string;
  email: string | null;
  fullName: string | null;
  isAnonymous: boolean;
  role: AppRole;
  /** effective permissions computed IN THE DATABASE (role + extras - denied). Owner has all. */
  permissions: Permission[];
  staffRoleName: string | null;
  /** how the role was decided. 'lookup_failed' means we could not find out, which is not the same as 'none' */
  roleStatus: 'active' | 'inactive' | 'none' | 'lookup_failed';
}

export class AuthError extends Error {
  constructor(public status: 401 | 403, message?: string) {
    super(message ?? (status === 401 ? 'Please sign in.' : 'You do not have permission to do that.'));
  }
}

/**
 * Resolves the current user and their privileges. NEVER trusts anything from the browser:
 * the user id comes from the verified Supabase session (`auth.getUser()` validates the JWT with Supabase)
 * and privileges are read from the database with the service role.
 */
export const getAuth = cache(async (): Promise<AuthContext | null> => {
  const supabase = await createSupabaseServer();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) return null;

  const admin = createSupabaseAdmin();
  const { data: ur, error: roleError } = await admin
    .from('user_roles')
    .select('role, is_active, staff_roles(name)')
    .eq('user_id', user.id)
    .maybeSingle();

  // Fail closed (the user stays a 'customer'), but never silently.
  if (roleError) console.error('[auth] user_roles lookup failed', { code: roleError.code, message: roleError.message, hint: roleError.hint });
  const roleStatus: AuthContext['roleStatus'] =
    roleError || serviceKeyReport().problem ? 'lookup_failed' : !ur ? 'none' : ur.is_active ? 'active' : 'inactive';

  let role: AppRole = 'customer';
  let permissions: Permission[] = [];
  let staffRoleName: string | null = null;

  if (ur?.is_active) {
    role = ur.role as AppRole;
    const { data: perms, error: permError } = await admin.rpc('effective_permissions', { p_user: user.id });
    if (permError) console.error('[auth] effective_permissions failed', { code: permError.code, message: permError.message });
    permissions = ((perms as string[] | null) ?? []).filter(isPermission);
    const sr = ur.staff_roles as unknown as { name: string } | { name: string }[] | null;
    staffRoleName = role === 'owner' ? 'Owner' : Array.isArray(sr) ? sr[0]?.name ?? null : sr?.name ?? null;
  }

  const { data: profile } = await admin.from('profiles').select('full_name').eq('id', user.id).maybeSingle();

  return {
    userId: user.id,
    email: user.email ?? null,
    fullName: profile?.full_name ?? (user.user_metadata?.full_name as string | undefined) ?? null,
    isAnonymous: Boolean((user as { is_anonymous?: boolean }).is_anonymous),
    role,
    permissions: role === 'owner' ? [...PERMISSIONS] : permissions,
    staffRoleName,
    roleStatus,
  };
});

export const hasPermission = (ctx: AuthContext | null, p: Permission) => !!ctx && (ctx.role === 'owner' || ctx.permissions.includes(p));
export const hasAnyPermission = (ctx: AuthContext | null, list: Permission[]) => list.some((p) => hasPermission(ctx, p));
export const isStaffLike = (ctx: AuthContext | null) => !!ctx && (ctx.role === 'owner' || ctx.role === 'staff');

// ---------------------------------------------------------------- guards for SERVER ACTIONS / ROUTE HANDLERS (throw)

/** Signed-in, non-anonymous customer (or staff) */
export async function requireUser(): Promise<AuthContext> {
  const ctx = await getAuth();
  if (!ctx || ctx.isAnonymous) throw new AuthError(401);
  return ctx;
}

/** Any active staff/owner; optionally with at least ONE of the given permissions. */
export async function requireStaff(anyOf?: Permission | Permission[]): Promise<AuthContext> {
  const ctx = await getAuth();
  if (!ctx) throw new AuthError(401);
  if (!isStaffLike(ctx)) throw new AuthError(403);
  const list = anyOf ? (Array.isArray(anyOf) ? anyOf : [anyOf]) : [];
  if (list.length && !hasAnyPermission(ctx, list)) throw new AuthError(403);
  return ctx;
}

/** Owner only (business settings, payment/AI settings, staff management, audit log, security). */
export async function requireOwner(): Promise<AuthContext> {
  const ctx = await getAuth();
  if (!ctx) throw new AuthError(401);
  if (ctx.role !== 'owner') throw new AuthError(403, 'Only the owner can do that.');
  return ctx;
}

// ---------------------------------------------------------------- guards for PAGES / LAYOUTS (redirect)

export async function requirePageStaff(anyOf?: Permission | Permission[]): Promise<AuthContext> {
  const ctx = await getAuth();
  if (!ctx) redirect('/admin/login');
  if (!isStaffLike(ctx)) redirect('/');
  const list = anyOf ? (Array.isArray(anyOf) ? anyOf : [anyOf]) : [];
  if (list.length && !hasAnyPermission(ctx, list)) redirect('/admin/forbidden');
  return ctx;
}

export async function requirePageOwner(): Promise<AuthContext> {
  const ctx = await getAuth();
  if (!ctx) redirect('/admin/login');
  if (ctx.role !== 'owner') redirect('/admin/forbidden');
  return ctx;
}

export async function requirePageUser(next = '/account'): Promise<AuthContext> {
  const ctx = await getAuth();
  if (!ctx || ctx.isAnonymous) redirect(`/login?next=${encodeURIComponent(next)}`);
  return ctx;
}
