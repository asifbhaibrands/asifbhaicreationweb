import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { withStaff, ok, staffConversation, addEvent } from '@/lib/chat/server';
import { idInput } from '@/lib/validation/chat';
import { audit } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  return withStaff(['resolve_conversations'], async (ctx) => {
    const { conversationId } = idInput.parse(await req.json());
    const conv = await staffConversation(ctx, conversationId);
    if (conv.status !== 'resolved') return ok({ ok: true });
    await createSupabaseAdmin().from('conversations').update({ status: conv.assigned_to ? 'human' : 'waiting_human', resolved_at: null, resolved_by: null }).eq('id', conv.id);
    await addEvent(conv.id, 'reopened', 'staff', ctx.userId);
    await audit(ctx, 'chat.reopen', 'conversation', conv.id);
    return ok({ ok: true });
  });
}
