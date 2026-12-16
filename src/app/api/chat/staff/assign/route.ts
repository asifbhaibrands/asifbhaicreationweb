import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { withStaff, ok, staffConversation, addEvent, endAssignments, notify, staffWith, displayName } from '@/lib/chat/server';
import { assignInput } from '@/lib/validation/chat';
import { audit } from '@/lib/audit';
import { UserError } from '@/lib/actions';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  return withStaff(['assign_conversations'], async (ctx) => {
    const { conversationId, staffId } = assignInput.parse(await req.json());
    const conv = await staffConversation(ctx, conversationId);
    if (conv.status === 'resolved') throw new UserError('Reopen this conversation first.');
    const target = (await staffWith(['reply_to_chats'])).find((s) => s.id === staffId);
    if (!target) throw new UserError('That person cannot take chats (they need the "Reply to customer chats" permission and an active account).');
    const kind = conv.assigned_to && conv.assigned_to !== staffId ? 'transfer' : 'assign';
    const db = createSupabaseAdmin();
    await endAssignments(conv.id);
    await db.from('conversation_assignments').insert({ conversation_id: conv.id, staff_id: staffId, assigned_by: ctx.userId, kind });
    await db.from('conversations').update({ status: 'human', assigned_to: staffId }).eq('id', conv.id);
    await addEvent(conv.id, kind === 'transfer' ? 'transferred' : 'assigned', 'staff', ctx.userId, { to: staffId, from: conv.assigned_to });
    await notify([staffId], { type: 'assigned', conversationId: conv.id, title: `${displayName(ctx)} assigned you a chat`, body: conv.last_message_preview ?? undefined, exclude: ctx.userId });
    await audit(ctx, `chat.${kind}`, 'conversation', conv.id, { to: staffId });
    return ok({ ok: true });
  });
}
