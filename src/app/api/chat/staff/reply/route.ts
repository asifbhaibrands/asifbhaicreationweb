import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { withStaff, ok, staffConversation, insertMessage, addEvent, endAssignments, displayName, notify, limit } from '@/lib/chat/server';
import { staffReplyInput } from '@/lib/validation/chat';
import { hasPermission } from '@/lib/auth/guards';
import { audit } from '@/lib/audit';
import { UserError } from '@/lib/actions';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  return withStaff(['reply_to_chats'], async (ctx) => {
    const { conversationId, body } = staffReplyInput.parse(await req.json());
    await limit(`chat:staffreply:${ctx.userId}`, 60, 60);
    const conv = await staffConversation(ctx, conversationId);
    if (conv.status === 'resolved') throw new UserError('This conversation is resolved. Reopen it to reply.');
    const db = createSupabaseAdmin();
    let claimed = false;
    if (conv.status !== 'human' || !conv.assigned_to) {
      if (conv.assigned_to && conv.assigned_to !== ctx.userId && !hasPermission(ctx, 'manage_chats')) throw new UserError('Another agent is handling this conversation.');
      if (!conv.assigned_to) {
        await endAssignments(conv.id);
        await db.from('conversation_assignments').insert({ conversation_id: conv.id, staff_id: ctx.userId, assigned_by: ctx.userId, kind: 'claim' });
        await db.from('conversations').update({ status: 'human', assigned_to: ctx.userId }).eq('id', conv.id);
        await addEvent(conv.id, 'claimed', 'staff', ctx.userId, { via: 'reply' });
        claimed = true;
      } else {
        await db.from('conversations').update({ status: 'human' }).eq('id', conv.id);
      }
    }
    const msg = await insertMessage(conv.id, 'staff', body, { senderId: ctx.userId, senderName: displayName(ctx) });
    if (conv.assigned_to && conv.assigned_to !== ctx.userId) {
      await notify([conv.assigned_to], { type: 'staff_reply', conversationId: conv.id, title: `${displayName(ctx)} replied to a chat you handle`, body: body.slice(0, 120) });
    }
    await audit(ctx, 'chat.reply', 'conversation', conv.id, { claimed });
    return ok({ message: msg, claimed });
  });
}
