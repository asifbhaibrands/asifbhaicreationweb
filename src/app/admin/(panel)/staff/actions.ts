'use server';
import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { requireOwner } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { audit } from '@/lib/audit';
import { runAction, UserError, type ActionResult } from '@/lib/actions';
import { siteUrl } from '@/lib/env';
import { isPermission } from '@/lib/auth/permissions';
import { inviteStaffSchema, roleSchema, updateStaffSchema } from '@/lib/validation/admin-catalog';

const BAN_FOREVER = '876000h';
const refresh = () => revalidatePath('/admin/staff');

function tempPassword() {
  // 20 chars from an unambiguous alphabet, cryptographically random, guaranteed to contain all classes
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789', '!@#$%*-_'];
  const all = sets.join('');
  const pick = (s: string) => s[randomBytes(1)[0] % s.length];
  const chars = sets.map(pick);
  while (chars.length < 20) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) { const j = randomBytes(1)[0] % (i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join('');
}

async function findProfileByEmail(email: string) {
  const esc = email.replace(/[\\%_]/g, (c) => `\\${c}`);
  const { data } = await createSupabaseAdmin().from('profiles').select('id, email').ilike('email', esc).limit(1);
  return data?.[0] as { id: string; email: string } | undefined;
}

async function assertRoleExists(id: string | null) {
  if (!id) return;
  const { data } = await createSupabaseAdmin().from('staff_roles').select('id').eq('id', id).maybeSingle();
  if (!data) throw new UserError('The selected role no longer exists.');
}

export interface InviteResult { userId: string; mode: 'invite' | 'password' | 'converted'; temporaryPassword?: string; emailSent: boolean }

export async function inviteStaffAction(input: unknown): Promise<ActionResult<InviteResult>> {
  return runAction(async () => {
    const ctx = await requireOwner();
    const v = inviteStaffSchema.parse(input);
    if (!v.staff_role_id && v.extra_permissions.length === 0) throw new UserError('Choose a role or at least one permission.');
    await assertRoleExists(v.staff_role_id);
    const db = createSupabaseAdmin();

    const existing = await findProfileByEmail(v.email);
    let userId: string | null = existing?.id ?? null;
    let createdNew = false;
    let result: InviteResult;

    if (userId) {
      const { data: ur } = await db.from('user_roles').select('role').eq('user_id', userId).maybeSingle();
      if (ur?.role === 'owner') throw new UserError('That email belongs to the owner account.');
      if (ur) throw new UserError('That person is already a staff member. Edit them from the staff list.');
      if (!v.convert_existing) throw new UserError('A customer account already exists for this email. Tick “Convert the existing customer account to staff” to give it staff access.');
      result = { userId, mode: 'converted', emailSent: false };
    } else if (v.mode === 'invite') {
      const { data, error } = await db.auth.admin.inviteUserByEmail(v.email, {
        data: { full_name: v.full_name },
        redirectTo: `${siteUrl()}/auth/confirm?type=invite&next=/reset-password`,
      });
      if (error || !data.user) {
        console.error('[staff invite] email failed', error?.message);
        // a failed send can still leave a never-used user behind: clean it up so the fallback can reuse the email
        const leftover = await findProfileByEmail(v.email);
        if (leftover) {
          const { data: u } = await db.auth.admin.getUserById(leftover.id);
          if (u.user && !u.user.last_sign_in_at && Date.now() - Date.parse(u.user.created_at) < 5 * 60_000) await db.auth.admin.deleteUser(leftover.id);
        }
        throw new UserError('The invitation email could not be sent (check the email/SMTP settings in Supabase). You can create the account with a temporary password instead.');
      }
      userId = data.user.id; createdNew = true;
      result = { userId, mode: 'invite', emailSent: true };
    } else {
      const password = tempPassword();
      const { data, error } = await db.auth.admin.createUser({ email: v.email, password, email_confirm: true, user_metadata: { full_name: v.full_name } });
      if (error || !data.user) {
        console.error('[staff create] failed', error?.message);
        throw new UserError('Could not create the account. Check that the email is valid and not already registered.');
      }
      userId = data.user.id; createdNew = true;
      result = { userId, mode: 'password', temporaryPassword: password, emailSent: false };
    }

    // privileges: ONLY ever 'staff'. The database additionally enforces a single owner.
    const { error: roleErr } = await db.from('user_roles').insert({
      user_id: userId, role: 'staff', staff_role_id: v.staff_role_id, extra_permissions: v.extra_permissions, denied_permissions: [], is_active: true, created_by: ctx.userId,
    });
    if (roleErr) {
      if (createdNew) await db.auth.admin.deleteUser(userId);
      throw roleErr;
    }
    await db.from('profiles').update({ full_name: v.full_name }).eq('id', userId).is('full_name', null);
    await db.from('staff_invitations').insert({
      email: v.email, full_name: v.full_name, staff_role_id: v.staff_role_id, extra_permissions: v.extra_permissions,
      status: result.mode === 'invite' ? 'pending' : 'accepted', accepted_at: result.mode === 'invite' ? null : new Date().toISOString(),
      invited_by: ctx.userId, user_id: userId,
    });
    await audit(ctx, 'staff.create', 'staff', userId, { email: v.email, method: result.mode, role: v.staff_role_id, extra: v.extra_permissions });
    refresh();
    return result;
  }, 'Staff member added');
}

export async function updateStaffAction(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireOwner();
    const v = updateStaffSchema.parse(input);
    if (v.user_id === ctx.userId) throw new UserError('You cannot change your own access here.');
    const db = createSupabaseAdmin();
    const { data: row } = await db.from('user_roles').select('role, is_active').eq('user_id', v.user_id).maybeSingle();
    if (!row) throw new UserError('Staff member not found.');
    if (row.role !== 'staff') throw new UserError('The owner account cannot be modified.');
    if (!v.staff_role_id && v.extra_permissions.length === 0) throw new UserError('Choose a role or at least one extra permission.');
    if (v.extra_permissions.some((p) => v.denied_permissions.includes(p))) throw new UserError('A permission cannot be both granted and denied.');
    await assertRoleExists(v.staff_role_id);
    const { error } = await db.from('user_roles').update({
      staff_role_id: v.staff_role_id, extra_permissions: v.extra_permissions, denied_permissions: v.denied_permissions, is_active: v.is_active,
    }).eq('user_id', v.user_id).eq('role', 'staff');
    if (error) throw error;
    if (row.is_active !== v.is_active) {
      // ban/unban blocks new logins and token refreshes; is_active=false already blocks every admin request immediately
      await db.auth.admin.updateUserById(v.user_id, { ban_duration: v.is_active ? 'none' : BAN_FOREVER });
    }
    await audit(ctx, row.is_active !== v.is_active ? (v.is_active ? 'staff.activate' : 'staff.deactivate') : 'staff.update', 'staff', v.user_id,
      { role: v.staff_role_id, extra: v.extra_permissions, denied: v.denied_permissions, active: v.is_active });
    refresh();
    return undefined;
  }, 'Staff member updated');
}

export async function revokeStaffAction(userId: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireOwner();
    if (!/^[0-9a-f-]{36}$/.test(userId)) throw new UserError('Invalid user.');
    if (userId === ctx.userId) throw new UserError('You cannot revoke your own access.');
    const db = createSupabaseAdmin();
    const { data: row } = await db.from('user_roles').select('role').eq('user_id', userId).maybeSingle();
    if (!row) throw new UserError('Staff member not found.');
    if (row.role !== 'staff') throw new UserError('The owner account cannot be modified.');
    const { error } = await db.from('user_roles').delete().eq('user_id', userId).eq('role', 'staff');
    if (error) throw error;
    await db.from('staff_invitations').update({ status: 'revoked' }).eq('user_id', userId).eq('status', 'pending');
    // make sure no leftover staff session keeps working for never-activated invites: ban pending (never signed in) accounts
    const { data: u } = await db.auth.admin.getUserById(userId);
    if (u.user && !u.user.last_sign_in_at) await db.auth.admin.updateUserById(userId, { ban_duration: BAN_FOREVER });
    await audit(ctx, 'staff.revoke', 'staff', userId);
    refresh();
    return undefined;
  }, 'Access revoked. The account remains as an ordinary customer account.');
}

export async function resendInviteAction(userId: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireOwner();
    const db = createSupabaseAdmin();
    const { data: row } = await db.from('user_roles').select('role').eq('user_id', userId).maybeSingle();
    if (!row || row.role !== 'staff') throw new UserError('Staff member not found.');
    const { data: u } = await db.auth.admin.getUserById(userId);
    if (!u.user?.email) throw new UserError('Account not found.');
    if (u.user.last_sign_in_at) throw new UserError('This person has already signed in. Use “Forgot password” on the login page if they need a new password.');
    const { error } = await db.auth.admin.inviteUserByEmail(u.user.email, {
      data: { full_name: (u.user.user_metadata?.full_name as string | undefined) ?? '' },
      redirectTo: `${siteUrl()}/auth/confirm?type=invite&next=/reset-password`,
    });
    if (error) { console.error('[staff resend]', error.message); throw new UserError('The invitation email could not be sent. Check the email settings in Supabase.'); }
    await db.from('staff_invitations').update({ expires_at: new Date(Date.now() + 7 * 86400_000).toISOString() }).eq('user_id', userId).eq('status', 'pending');
    await audit(ctx, 'staff.resend_invite', 'staff', userId);
    return undefined;
  }, 'Invitation sent again');
}

// ------------------------------------------------------------------ custom roles
export async function saveRoleAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const ctx = await requireOwner();
    const r = roleSchema.parse(input);
    const perms = r.permissions.filter(isPermission);
    const db = createSupabaseAdmin();
    const { data: dup } = await db.from('staff_roles').select('id').ilike('name', r.name.replace(/[\\%_]/g, (c) => `\\${c}`)).limit(1);
    if (dup?.length && dup[0].id !== r.id) throw new UserError('A role with that name already exists.');
    let id = r.id;
    if (id) {
      const { data: ex } = await db.from('staff_roles').select('is_system').eq('id', id).maybeSingle();
      if (!ex) throw new UserError('Role not found.');
      if (ex.is_system) throw new UserError('Predefined roles cannot be edited. Create a custom role instead.');
      const { error } = await db.from('staff_roles').update({ name: r.name, description: r.description }).eq('id', id).eq('is_system', false);
      if (error) throw error;
      await db.from('staff_role_permissions').delete().eq('role_id', id);
    } else {
      const { data, error } = await db.from('staff_roles').insert({ name: r.name, description: r.description, is_system: false, created_by: ctx.userId }).select('id').single();
      if (error) throw error;
      id = data.id as string;
    }
    if (perms.length) {
      const { error } = await db.from('staff_role_permissions').insert(perms.map((permission_key) => ({ role_id: id, permission_key })));
      if (error) throw error;
    }
    await audit(ctx, r.id ? 'role.update' : 'role.create', 'staff_role', id, { name: r.name, permissions: perms });
    refresh();
    return { id: id as string };
  }, 'Role saved');
}

export async function deleteRoleAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireOwner();
    const db = createSupabaseAdmin();
    const { data: role } = await db.from('staff_roles').select('name, is_system').eq('id', id).maybeSingle();
    if (!role) throw new UserError('Role not found.');
    if (role.is_system) throw new UserError('Predefined roles cannot be deleted.');
    const { count } = await db.from('user_roles').select('user_id', { count: 'exact', head: true }).eq('staff_role_id', id);
    if (count) throw new UserError(`This role is assigned to ${count} staff member${count === 1 ? '' : 's'}. Reassign them first.`);
    const { error } = await db.from('staff_roles').delete().eq('id', id).eq('is_system', false);
    if (error) throw error;
    await audit(ctx, 'role.delete', 'staff_role', id, { name: role.name });
    refresh();
    return undefined;
  }, 'Role deleted');
}
