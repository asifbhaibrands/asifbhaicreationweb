import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { withStaff, ok, staffConversation, insertMessage, addEvent, endAssignments, getChatSettings } from '@/lib/chat/server';
import { idInput } from '@/lib/validation/chat';
import { resolveAi } from '@/lib/ai/provider';
import { audit } from '@/lib/audit';
import { UserError } from '@/lib/actions';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  return withStaff(['reply_to_chats', 'manage_chats', 'assign_conversations'], async (ctx) => {
    const { conversationId } = idInput.parse(await req.json());
    const conv = await staffConversation(ctx, conversationId);
    if (conv.status === 'resolved') throw new UserError('Reopen this conversation first.');
    const s = await getChatSettings();
    if (!s.ai_enabled || !s.ai_auto_response || !resolveAi(s)) throw new UserError('The AI assistant is not enabled or configured, so the chat cannot be returned to it.');
    await endAssignments(conv.id);
    await createSupabaseAdmin().from('conversations').update({ status: 'ai', assigned_to: null }).eq('id', conv.id);
    await addEvent(conv.id, 'returned_to_ai', 'staff', ctx.userId);
    await insertMessage(conv.id, 'system', 'You are back with our assistant. You can tap "Talk to a person" at any time.', { metadata: { kind: 'returned_to_ai' } });
    await audit(ctx, 'chat.return_to_ai', 'conversation', conv.id);
    return ok({ ok: true });
  });
}
