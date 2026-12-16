import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { withStaff, ok, staffConversation, insertMessage, addEvent, endAssignments, displayName } from '@/lib/chat/server';
import { idInput } from '@/lib/validation/chat';
import { hasPermission } from '@/lib/auth/guards';
import { audit } from '@/lib/audit';
import { UserError } from '@/lib/actions';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  return withStaff(['reply_to_chats'], async (ctx) => {
    const { conversationId } = idInput.parse(await req.json());
    const conv = await staffConversation(ctx, conversationId);
    if (conv.status === 'resolved') throw new UserError('Reopen this conversation first.');
    if (conv.assigned_to === ctx.userId && conv.status === 'human') return ok({ ok: true });
    if (conv.assigned_to && conv.assigned_to !== ctx.userId && !hasPermission(ctx, 'manage_chats')) throw new UserError('Another agent is handling this conversation.');
    const db = createSupabaseAdmin();
    await endAssignments(conv.id);
    await db.from('conversation_assignments').insert({ conversation_id: conv.id, staff_id: ctx.userId, assigned_by: ctx.userId, kind: 'claim' });
    await db.from('conversations').update({ status: 'human', assigned_to: ctx.userId }).eq('id', conv.id);
    await addEvent(conv.id, 'claimed', 'staff', ctx.userId);
    await insertMessage(conv.id, 'system', `${displayName(ctx)} has joined the conversation.`, { metadata: { kind: 'joined' } });
    await audit(ctx, 'chat.claim', 'conversation', conv.id);
    return ok({ ok: true });
  });
}
