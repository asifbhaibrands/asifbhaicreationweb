import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { handle, ok, requireCustomer, ownConversation, limit, getChatSettings, insertMessage, addEvent, notify, notifyCustomerMessage, staffWith, MSG_COLS } from '@/lib/chat/server';
import { messageInput } from '@/lib/validation/chat';
import { runAssistant, TEXT_UNAVAILABLE, TEXT_CAP } from '@/lib/ai/pipeline';
import { resolveAi } from '@/lib/ai/provider';
import { UserError } from '@/lib/actions';
import type { ChatMessage } from '@/lib/chat/types';

export const dynamic = 'force-dynamic';
export const maxDuration = 45;

export async function POST(req: Request) {
  return handle(async () => {
    const me = await requireCustomer();
    const { conversationId, body } = messageInput.parse(await req.json());
    await limit(`chat:msg:${me.userId}:${me.ip}`, 20, 60);
    await limit(`chat:msg-ip:${me.ip}`, 120, 600, 'Too many messages from your network. Please try again shortly.');
    let conv = await ownConversation(conversationId, me.userId);
    const s = await getChatSettings();
    if (!s.chatbot_enabled) throw new UserError('Chat is currently unavailable.');
    const db = createSupabaseAdmin();
    const out: ChatMessage[] = [];

    if (conv.status === 'resolved') {
      await db.from('conversations').update({ status: 'ai', resolved_at: null, resolved_by: null, assigned_to: null }).eq('id', conv.id);
      await addEvent(conv.id, 'reopened', 'customer', me.userId);
      conv = { ...conv, status: 'ai', assigned_to: null, resolved_at: null };
    }

    // history BEFORE this message (for context + first-message detection)
    const { data: prior } = await db.from('conversation_messages').select('sender_type,body').eq('conversation_id', conv.id)
      .in('sender_type', ['customer', 'ai']).order('created_at', { ascending: false }).limit(12);
    const history = (prior ?? []).reverse().map((m) => ({ role: m.sender_type as 'customer' | 'ai', body: m.body as string }));

    const customerMsg = await insertMessage(conv.id, 'customer', body, { senderId: me.userId, senderName: conv.customer_name });
    out.push(customerMsg);

    const isFirst = !history.some((h) => h.role === 'customer');
    if (isFirst) {
      const owners = await staffWith(['manage_chats']);
      await notify(owners.map((o) => o.id), { type: 'new_conversation', conversationId: conv.id, title: 'New chat started', body: body.slice(0, 120) });
    }

    // Human handling: NO AI reply, staff is notified (throttled)
    if (conv.status === 'waiting_human' || conv.status === 'human') {
      await notifyCustomerMessage(conv, body.slice(0, 120));
      return ok({ messages: out, status: conv.status });
    }

    // AI handling
    const aiOn = s.ai_enabled && s.ai_auto_response && !!resolveAi(s);
    if (!aiOn) {
      const { data: recent } = await db.from('conversation_messages').select('metadata').eq('conversation_id', conv.id).eq('sender_type', 'system').order('created_at', { ascending: false }).limit(1);
      const dup = (recent?.[0]?.metadata as { kind?: string } | undefined)?.kind === 'ai_unavailable' && history.length > 0 && history[history.length - 1].role === 'customer';
      if (!dup) out.push(await insertMessage(conv.id, 'system', TEXT_UNAVAILABLE, { metadata: { kind: 'ai_unavailable' } }));
      await notifyCustomerMessage(conv, body.slice(0, 120));
      return ok({ messages: out, status: conv.status });
    }
    if (conv.ai_message_count >= s.max_ai_messages_per_conversation) {
      out.push(await insertMessage(conv.id, 'system', TEXT_CAP, { metadata: { kind: 'ai_cap' } }));
      return ok({ messages: out, status: conv.status });
    }
    await limit(`chat:ai:${me.userId}`, 12, 60, 'Please slow down a little. I will answer in a moment.');
    await limit(`chat:ai-ip:${me.ip}`, 60, 3600, 'Too many questions from your network. Please try again later or talk to a person.');

    const r = await runAssistant({ text: body, history, settings: s, user: { id: me.userId, isAnonymous: me.isAnonymous }, ip: me.ip });
    if (r.kind === 'canned') {
      await addEvent(conv.id, 'ai_blocked_offtopic', 'ai', null, { verdict: r.classification.verdict, topic: r.reason });
      out.push(await insertMessage(conv.id, 'ai', r.text, { senderName: 'Assistant', metadata: { canned: true, verdict: r.classification.verdict } }));
    } else if (r.kind === 'ai') {
      out.push(await insertMessage(conv.id, 'ai', r.text, { senderName: 'Assistant' }));
    } else {
      out.push(await insertMessage(conv.id, 'system', r.text, { metadata: { kind: r.kind, reason: r.reason } }));
    }
    void MSG_COLS;
    return ok({ messages: out, status: 'ai' });
  });
}
