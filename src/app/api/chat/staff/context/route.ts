import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { withStaff, ok, staffConversation, staffWith } from '@/lib/chat/server';
import { idInput } from '@/lib/validation/chat';
import { hasAnyPermission } from '@/lib/auth/guards';
import { SUPPORT_PERMISSIONS } from '@/lib/chat/types';

export const dynamic = 'force-dynamic';

/** Sidebar data for a conversation the caller may access: customer, events, linked orders (needs view_orders), assignable staff. */
export async function GET(req: Request) {
  return withStaff([...SUPPORT_PERMISSIONS], async (ctx) => {
    const { conversationId } = idInput.parse({ conversationId: new URL(req.url).searchParams.get('conversationId') });
    const conv = await staffConversation(ctx, conversationId);
    const db = createSupabaseAdmin();
    const { data: u } = await db.auth.admin.getUserById(conv.customer_user_id);
    const registered = !!u.user && !(u.user as { is_anonymous?: boolean }).is_anonymous;
    const { data: customer } = registered ? await db.from('customers').select('full_name,email,phone,status,created_at').eq('user_id', conv.customer_user_id).maybeSingle() : { data: null };
    const { data: events } = await db.from('conversation_events').select('id,event_type,actor_type,actor_id,payload,created_at').eq('conversation_id', conv.id).order('created_at', { ascending: false }).limit(30);
    let orders: unknown[] | null = null;
    if (registered && hasAnyPermission(ctx, ['view_orders', 'manage_orders'])) {
      const { data } = await db.from('orders').select('id,order_number,status,payment_status,total,currency,placed_at').eq('user_id', conv.customer_user_id).order('placed_at', { ascending: false }).limit(5);
      orders = data ?? [];
    }
    const staff = hasAnyPermission(ctx, ['assign_conversations']) ? await staffWith(['reply_to_chats']) : [];
    const names = new Map((await staffWith(['reply_to_chats', 'manage_chats', 'assign_conversations', 'resolve_conversations'])).map((s) => [s.id, s.name]));
    return ok({
      customer: { registered, name: customer?.full_name ?? conv.customer_name, email: customer?.email ?? conv.customer_email, phone: customer?.phone ?? null, blocked: customer?.status === 'blocked' },
      events: events ?? [], orders, canSeeOrders: orders !== null, staff, assigneeName: conv.assigned_to ? names.get(conv.assigned_to) ?? null : null,
    });
  });
}
