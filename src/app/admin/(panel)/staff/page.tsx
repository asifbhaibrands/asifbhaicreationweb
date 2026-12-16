import Link from 'next/link';
import { requirePageOwner } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { PERMISSION_LABELS, isPermission } from '@/lib/auth/permissions';
import { formatDate, cn } from '@/lib/format';
import { PageHeader } from '@/components/admin/page-header';
import { Badge, EmptyState } from '@/components/ui/feedback';
import { InviteForm, RoleEditor, StaffEditor, type RoleOption } from '@/components/admin/staff/staff-forms';

export const metadata = { title: 'Staff & roles' };

export default async function StaffPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requirePageOwner();
  const sp = await searchParams;
  const tab = sp.tab === 'roles' ? 'roles' : 'team';
  const db = createSupabaseAdmin();

  const [{ data: urs }, { data: roleRows }, { data: rps }, { data: invites }] = await Promise.all([
    db.from('user_roles').select('user_id, role, staff_role_id, extra_permissions, denied_permissions, is_active, created_at'),
    db.from('staff_roles').select('id, name, description, is_system').order('is_system', { ascending: false }).order('name'),
    db.from('staff_role_permissions').select('role_id, permission_key'),
    db.from('staff_invitations').select('user_id, status').eq('status', 'pending'),
  ]);
  const ids = (urs ?? []).map((u) => u.user_id as string);
  const { data: profiles } = ids.length ? await db.from('profiles').select('id, email, full_name').in('id', ids) : { data: [] };
  const prof = new Map((profiles ?? []).map((p) => [p.id as string, p]));
  const pendingInvite = new Set((invites ?? []).map((i) => i.user_id as string));

  const assigned = new Map<string, number>();
  (urs ?? []).forEach((u) => u.staff_role_id && assigned.set(u.staff_role_id as string, (assigned.get(u.staff_role_id as string) ?? 0) + 1));
  const roles: RoleOption[] = (roleRows ?? []).map((r) => ({
    id: r.id, name: r.name, description: r.description, is_system: r.is_system, assigned: assigned.get(r.id) ?? 0,
    permissions: (rps ?? []).filter((p) => p.role_id === r.id).map((p) => p.permission_key as string),
  }));
  const roleName = new Map(roles.map((r) => [r.id, r.name]));

  const staff = (urs ?? []).filter((u) => u.role === 'staff');
  const owner = (urs ?? []).find((u) => u.role === 'owner');
  const editUser = sp.edit && sp.edit !== 'new' && tab === 'team' ? staff.find((u) => u.user_id === sp.edit) : undefined;
  const editRole = sp.edit && sp.edit !== 'new' && tab === 'roles' ? roles.find((r) => r.id === sp.edit && !r.is_system) : undefined;

  return (
    <>
      <PageHeader title="Staff & roles" description="Give your team separate logins with exactly the access they need. Only you can manage this page."
        actions={tab === 'team' && sp.edit !== 'new' ? <Link href="/admin/staff?edit=new" className="btn-primary">Add staff member</Link> : tab === 'roles' && sp.edit !== 'new' ? <Link href="/admin/staff?tab=roles&edit=new" className="btn-primary">New custom role</Link> : undefined} />
      <nav className="mb-5 flex gap-1 border-b border-stone-200" aria-label="Staff sections">
        {([['team', 'Team'], ['roles', 'Roles']] as const).map(([k, l]) => (
          <Link key={k} href={k === 'team' ? '/admin/staff' : '/admin/staff?tab=roles'} className={cn('border-b-2 px-3 py-2.5 text-xs uppercase tracking-wider2', k === tab ? 'border-ink text-ink' : 'border-transparent text-stone-500 hover:text-ink')}>{l}</Link>
        ))}
      </nav>

      {tab === 'team' && (
        <>
          {sp.edit === 'new' && <InviteForm roles={roles} />}
          {editUser && (
            <StaffEditor key={editUser.user_id} roles={roles} user={{
              id: editUser.user_id, name: prof.get(editUser.user_id)?.full_name ?? '', email: prof.get(editUser.user_id)?.email ?? '',
              staff_role_id: editUser.staff_role_id, extra: ((editUser.extra_permissions as string[]) ?? []).filter(isPermission),
              denied: ((editUser.denied_permissions as string[]) ?? []).filter(isPermission), is_active: editUser.is_active, pendingInvite: pendingInvite.has(editUser.user_id),
            }} />
          )}
          <div className="admin-card overflow-hidden">
            <ul className="divide-y divide-stone-100">
              {owner && (
                <li className="flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-0 flex-1"><p className="truncate font-medium">{prof.get(owner.user_id)?.full_name || prof.get(owner.user_id)?.email || 'Owner'}{owner.user_id === me.userId ? ' (you)' : ''}</p><p className="truncate text-xs text-stone-500">{prof.get(owner.user_id)?.email}</p></div>
                  <Badge tone="dark">Owner</Badge><span className="text-xs text-stone-500">Full access</span>
                </li>
              )}
              {staff.length === 0 && <li><EmptyState title="No staff yet" body="Add a team member to give them their own login." action={<Link href="/admin/staff?edit=new" className="btn-primary">Add staff member</Link>} /></li>}
              {staff.map((u) => {
                const p = prof.get(u.user_id);
                const extra = ((u.extra_permissions as string[]) ?? []).filter(isPermission);
                return (
                  <li key={u.user_id} className="flex flex-wrap items-center gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{p?.full_name || p?.email}</p>
                      <p className="truncate text-xs text-stone-500">{p?.email} · {u.staff_role_id ? roleName.get(u.staff_role_id as string) ?? 'Role' : 'Custom permissions'}{extra.length ? ` + ${extra.map((x) => PERMISSION_LABELS[x].label.toLowerCase()).join(', ')}` : ''} · added {formatDate(u.created_at)}</p>
                    </div>
                    {pendingInvite.has(u.user_id) && <Badge tone="info">Invite pending</Badge>}
                    <Badge tone={u.is_active ? 'success' : 'neutral'}>{u.is_active ? 'Active' : 'Inactive'}</Badge>
                    <Link href={`/admin/staff?edit=${u.user_id}`} className="btn-outline btn-sm">Manage</Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}

      {tab === 'roles' && (
        <>
          {sp.edit === 'new' && <RoleEditor key="new" role={null} />}
          {editRole && <RoleEditor key={editRole.id} role={editRole} />}
          <div className="admin-card overflow-hidden">
            <ul className="divide-y divide-stone-100">
              {roles.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{r.name} {r.is_system ? <Badge className="ml-1">Predefined</Badge> : <Badge tone="info" className="ml-1">Custom</Badge>}</p>
                    <p className="text-xs text-stone-500">{r.description ?? ''} {r.permissions.length} permissions · {r.assigned} assigned</p>
                    <p className="mt-1 text-xs text-stone-500">{r.permissions.filter(isPermission).map((p) => PERMISSION_LABELS[p].label).join(', ') || 'No permissions'}</p>
                  </div>
                  {!r.is_system && <Link href={`/admin/staff?tab=roles&edit=${r.id}`} className="btn-outline btn-sm">Edit</Link>}
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </>
  );
}
