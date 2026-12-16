import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { handle, ok, requireCustomer, ownConversation, limit, getChatSettings, insertMessage, addEvent, notify, staffWith } from '@/lib/chat/server';
import { handoverInput } from '@/lib/validation/chat';
import { isWithinSupportHours } from '@/lib/chat/hours';
import { UserError } from '@/lib/actions';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  return handle(async () => {
    const me = await requireCustomer();
    const input = handoverInput.parse(await req.json());
    await limit(`chat:handover:${me.userId}:${me.ip}`, 5, 600, 'Please wait a few minutes before requesting again.');
    const conv = await ownConversation(input.conversationId, me.userId);
    const s = await getChatSettings();
    if (!s.chatbot_enabled) throw new UserError('Chat is currently unavailable.');
    if (!s.live_support_enabled) throw new UserError('Live support is not available right now. Please contact us through the details on our contact page.');
    if (conv.status === 'waiting_human' || conv.status === 'human') return ok({ conversation: conv, messages: [] });

    const offline = !isWithinSupportHours(s.support_hours, s.support_timezone);
    const db = createSupabaseAdmin();
    const patch: Record<string, unknown> = { status: 'waiting_human', human_requested_at: new Date().toISOString(), resolved_at: null, resolved_by: null };
    if (input.name) patch.customer_name = input.name;
    if (input.email) patch.customer_email = input.email;
    const { error } = await db.from('conversations').update(patch).eq('id', conv.id);
    if (error) throw error;
    const msg = await insertMessage(conv.id, 'system', offline ? s.offline_message : s.handover_message, { metadata: { kind: 'handover', offline } });
    await addEvent(conv.id, 'human_requested', 'customer', me.userId, { offline });
    const staff = await staffWith(['reply_to_chats', 'manage_chats']);
    await notify(staff.map((x) => x.id), {
      type: 'human_requested', conversationId: conv.id,
      title: `${input.name || conv.customer_name || 'A customer'} asked for a person`, body: offline ? 'Requested outside support hours' : undefined,
    });
    const { data: fresh } = await db.from('conversations').select('*').eq('id', conv.id).single();
    return ok({ conversation: fresh, messages: [msg], offline });
  });
}
