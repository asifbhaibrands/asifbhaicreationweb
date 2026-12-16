'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Field, Input, Select, Textarea, Checkbox } from '@/components/ui/form';
import { Alert } from '@/components/ui/feedback';
import { ConfirmButton } from '@/components/ui/confirm-button';
import { useToast } from '@/components/ui/toast';
import type { Permission } from '@/lib/auth/permissions';
import { OverrideMatrix, PermissionChecklist } from './permission-matrix';
import { inviteStaffAction, updateStaffAction, revokeStaffAction, resendInviteAction, saveRoleAction, deleteRoleAction, type InviteResult } from '@/app/admin/(panel)/staff/actions';

export interface RoleOption { id: string; name: string; permissions: string[]; is_system: boolean; description: string | null; assigned: number }

export function InviteForm({ roles }: { roles: RoleOption[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [f, setF] = useState({ email: '', full_name: '', staff_role_id: '', extra: [] as Permission[], convert_existing: false });
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState<InviteResult | null>(null);
  const [pending, start] = useTransition();
  const role = roles.find((r) => r.id === f.staff_role_id);

  function submit(mode: 'invite' | 'password') {
    start(async () => {
      setErrors({}); setFailure(null);
      const r = await inviteStaffAction({ email: f.email, full_name: f.full_name, staff_role_id: f.staff_role_id || null, extra_permissions: f.extra, mode, convert_existing: f.convert_existing });
      if (!r.ok) { setErrors(r.fieldErrors ?? {}); setFailure(r.error); toast(r.error, 'error'); return; }
      setDone(r.data); toast(r.message ?? 'Done'); router.refresh();
    });
  }

  if (done) {
    return (
      <div className="admin-card mb-6 space-y-3 p-4 sm:p-6">
        <h2 className="font-sans text-sm font-medium uppercase tracking-wider2">Staff member added</h2>
        {done.mode === 'invite' && <Alert tone="success">An invitation email was sent to {f.email}. They set their password from the link in that email, then sign in at /admin/login.</Alert>}
        {done.mode === 'converted' && <Alert tone="success">The existing account for {f.email} now has staff access. They sign in with their current password at /admin/login.</Alert>}
        {done.mode === 'password' && (
          <Alert tone="warning">
            <p className="font-medium">Temporary password — shown only once. Copy it now and share it privately.</p>
            <p className="mt-2 select-all break-all rounded bg-paper px-3 py-2 font-mono text-base">{done.temporaryPassword}</p>
            <p className="mt-2 text-xs">Sign in at /admin/login with {f.email}. Ask them to change it straight away using “Forgot password”.</p>
          </Alert>
        )}
        <button className="btn-outline btn-sm" onClick={() => router.replace('/admin/staff')}>Back to staff</button>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit('invite'); }} className="admin-card mb-6 space-y-4 p-4 sm:p-6">
      <h2 className="font-sans text-sm font-medium uppercase tracking-wider2">Add staff member</h2>
      {failure && <Alert tone="danger">{failure}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" htmlFor="i-n" required error={errors.full_name}><Input id="i-n" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></Field>
        <Field label="Email" htmlFor="i-e" required error={errors.email}><Input id="i-e" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Role" htmlFor="i-r" error={errors.staff_role_id} hint={role ? `Includes ${role.permissions.length} permissions` : 'Or leave empty and tick individual permissions below'}>
          <Select id="i-r" value={f.staff_role_id} onChange={(e) => setF({ ...f, staff_role_id: e.target.value })}>
            <option value="">No role (custom permissions only)</option>
            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}{r.is_system ? '' : ' (custom)'}</option>)}
          </Select>
        </Field>
      </div>
      <div>
        <span className="field-label">Extra permissions on top of the role</span>
        <OverrideMatrix allowDeny={false} rolePerms={new Set(role?.permissions ?? [])} extra={f.extra} denied={[]} onChange={(e) => setF({ ...f, extra: e })} />
      </div>
      <Checkbox label="Convert the existing customer account to staff (only if this email already has an account)" checked={f.convert_existing} onChange={(e) => setF({ ...f, convert_existing: e.target.checked })} />
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn-ghost btn-sm" disabled={pending} onClick={() => router.replace('/admin/staff')}>Cancel</button>
        {failure && /temporary password/.test(failure) && (
          <ConfirmButton variant="primary" className="btn-outline btn-sm" title="Create with a temporary password" confirmLabel="Create account"
            message="The account is created immediately with a random temporary password that is shown once on the next screen. Share it with the person privately."
            action={async () => { const r = await inviteStaffAction({ email: f.email, full_name: f.full_name, staff_role_id: f.staff_role_id || null, extra_permissions: f.extra, mode: 'password', convert_existing: f.convert_existing }); if (r.ok) { setDone(r.data); router.refresh(); } return r; }}>
            Create with temporary password
          </ConfirmButton>
        )}
        <button className="btn-primary btn-sm" disabled={pending}>{pending ? 'Sending…' : 'Send invitation email'}</button>
      </div>
    </form>
  );
}

export function StaffEditor({ user, roles }: {
  user: { id: string; name: string; email: string; staff_role_id: string | null; extra: Permission[]; denied: Permission[]; is_active: boolean; pendingInvite: boolean };
  roles: RoleOption[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [roleId, setRoleId] = useState(user.staff_role_id ?? '');
  const [extra, setExtra] = useState(user.extra);
  const [denied, setDenied] = useState(user.denied);
  const [active, setActive] = useState(user.is_active);
  const [pending, start] = useTransition();
  const role = roles.find((r) => r.id === roleId);

  const save = () => start(async () => {
    const r = await updateStaffAction({ user_id: user.id, staff_role_id: roleId || null, extra_permissions: extra, denied_permissions: denied, is_active: active });
    toast(r.ok ? (r.message ?? 'Saved') : r.error, r.ok ? 'success' : 'error');
    if (r.ok) { router.replace('/admin/staff'); router.refresh(); }
  });

  return (
    <div className="admin-card mb-6 space-y-4 p-4 sm:p-6">
      <div><h2 className="font-sans text-sm font-medium uppercase tracking-wider2">Edit {user.name || user.email}</h2><p className="text-xs text-stone-500">{user.email}</p></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Role" htmlFor="e-r"><Select id="e-r" value={roleId} onChange={(e) => setRoleId(e.target.value)}>
          <option value="">No role (custom permissions only)</option>
          {roles.map((r) => <option key={r.id} value={r.id}>{r.name}{r.is_system ? '' : ' (custom)'}</option>)}
        </Select></Field>
        <div className="flex items-end pb-2"><Checkbox label="Account is active (inactive staff cannot sign in to the admin)" checked={active} onChange={(e) => setActive(e.target.checked)} /></div>
      </div>
      <OverrideMatrix rolePerms={new Set(role?.permissions ?? [])} extra={extra} denied={denied} onChange={(e, d) => { setExtra(e); setDenied(d); }} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {user.pendingInvite && <button className="btn-outline btn-sm" disabled={pending} onClick={() => start(async () => { const r = await resendInviteAction(user.id); toast(r.ok ? (r.message ?? 'Sent') : r.error, r.ok ? 'success' : 'error'); })}>Resend invite</button>}
          <ConfirmButton title="Revoke access" confirmLabel="Revoke" message={`Remove all staff access for ${user.name || user.email}? Their login remains as an ordinary customer account.`}
            action={() => revokeStaffAction(user.id)} onDone={(r) => { if (r.ok) { router.replace('/admin/staff'); router.refresh(); } }}>Revoke access</ConfirmButton>
        </div>
        <div className="flex gap-2">
          <button className="btn-ghost btn-sm" disabled={pending} onClick={() => router.replace('/admin/staff')}>Cancel</button>
          <button className="btn-primary btn-sm" disabled={pending} onClick={save}>{pending ? 'Saving…' : 'Save changes'}</button>
        </div>
      </div>
    </div>
  );
}

export function RoleEditor({ role }: { role: RoleOption | null }) {
  const router = useRouter();
  const { toast } = useToast();
  const [name, setName] = useState(role?.name ?? '');
  const [description, setDescription] = useState(role?.description ?? '');
  const [perms, setPerms] = useState<Permission[]>((role?.permissions ?? []) as Permission[]);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [pending, start] = useTransition();
  const save = () => start(async () => {
    setErrors({});
    const r = await saveRoleAction({ id: role?.id, name, description, permissions: perms });
    if (!r.ok) { setErrors(r.fieldErrors ?? {}); toast(r.error, 'error'); return; }
    toast(r.message ?? 'Saved'); router.replace('/admin/staff?tab=roles'); router.refresh();
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} className="admin-card mb-6 space-y-4 p-4 sm:p-6">
      <h2 className="font-sans text-sm font-medium uppercase tracking-wider2">{role ? 'Edit role' : 'New custom role'}</h2>
      <Field label="Role name" htmlFor="r-n" required error={errors.name}><Input id="r-n" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Description" htmlFor="r-d" error={errors.description}><Textarea id="r-d" rows={2} maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
      <PermissionChecklist value={perms} onChange={setPerms} />
      <p className="field-hint">Business settings, staff management, payments, security and AI settings are owner-only and cannot be granted.</p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>{role && <ConfirmButton title="Delete role" confirmLabel="Delete" message={`Delete the role “${role.name}”?`} action={() => deleteRoleAction(role.id)} onDone={(r) => { if (r.ok) { router.replace('/admin/staff?tab=roles'); router.refresh(); } }}>Delete role</ConfirmButton>}</div>
        <div className="flex gap-2">
          <button type="button" className="btn-ghost btn-sm" disabled={pending} onClick={() => router.replace('/admin/staff?tab=roles')}>Cancel</button>
          <button className="btn-primary btn-sm" disabled={pending}>{pending ? 'Saving…' : 'Save role'}</button>
        </div>
      </div>
    </form>
  );
}
