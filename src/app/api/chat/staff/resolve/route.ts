import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { withStaff, ok, staffConversation, insertMessage, addEvent, endAssignments } from '@/lib/chat/server';
import { idInput } from '@/lib/validation/chat';
import { audit } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  return withStaff(['resolve_conversations'], async (ctx) => {
    const { conversationId } = idInput.parse(await req.json());
    const conv = await staffConversation(ctx, conversationId);
    if (conv.status === 'resolved') return ok({ ok: true });
    await endAssignments(conv.id);
    await createSupabaseAdmin().from('conversations').update({ status: 'resolved', resolved_at: new Date().toISOString(), resolved_by: ctx.userId }).eq('id', conv.id);
    await addEvent(conv.id, 'resolved', 'staff', ctx.userId);
    await insertMessage(conv.id, 'system', 'This conversation has been marked as resolved. Send a message any time to continue.', { metadata: { kind: 'resolved' } });
    await audit(ctx, 'chat.resolve', 'conversation', conv.id);
    return ok({ ok: true });
  });
}
