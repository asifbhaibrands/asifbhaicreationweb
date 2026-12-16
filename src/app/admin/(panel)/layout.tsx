import { redirect } from 'next/navigation';
import { requirePageStaff, hasAnyPermission } from '@/lib/auth/guards';
import { ADMIN_NAV } from '@/lib/auth/permissions';
import { AdminShell } from '@/components/admin/sidebar';
import { NotificationsBell } from '@/components/admin/chat/notifications-bell';
import { signOutAction } from '@/lib/auth/actions';

export const dynamic = 'force-dynamic';

export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requirePageStaff(); // any active staff/owner; each page adds its own permission check
  const items = ADMIN_NAV.filter((i) => (i.ownerOnly ? ctx.role === 'owner' : !i.anyOf || hasAnyPermission(ctx, i.anyOf)))
    .map(({ href, label, icon, section }) => ({ href, label, icon, section }));
  if (!items.length) redirect('/');
  const canChat = ctx.role === 'owner' || ctx.permissions.some((p) => ['manage_chats', 'reply_to_chats', 'assign_conversations', 'resolve_conversations'].includes(p));

  return (
    <AdminShell
      items={items}
      user={{ name: ctx.fullName || ctx.email || 'Staff', role: ctx.staffRoleName ?? ctx.role }}
      notifications={canChat ? <NotificationsBell userId={ctx.userId} /> : null}
      signOut={
        <form action={signOutAction.bind(null, '/admin/login')}>
          <button className="btn-outline btn-sm" type="submit">Sign out</button>
        </form>
      }
    >
      {children}
    </AdminShell>
  );
}
