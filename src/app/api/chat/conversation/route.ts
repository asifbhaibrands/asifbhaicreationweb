import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { handle, ok, requireCustomer, limit, getChatSettings, addEvent, CONV_COLS, MSG_COLS } from '@/lib/chat/server';
import { conversationInput } from '@/lib/validation/chat';
import { UserError } from '@/lib/actions';
import type { ChatConversation } from '@/lib/chat/types';

export const dynamic = 'force-dynamic';

/** Get (or, with create:true, create) the caller's open conversation, plus its recent history. */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await requireCustomer();
    const { create } = conversationInput.parse(await req.json().catch(() => ({})));
    await limit(`chat:conv:${me.userId}:${me.ip}`, 20, 60);
    const settings = await getChatSettings();
    if (!settings.chatbot_enabled) throw new UserError('Chat is currently unavailable.');
    const db = createSupabaseAdmin();

    let { data: conv } = await db.from('conversations').select(CONV_COLS).eq('customer_user_id', me.userId).neq('status', 'resolved')
      .order('last_message_at', { ascending: false }).limit(1).maybeSingle();
    if (!conv) {
      // fall back to the latest resolved one so history remains visible; a new message reopens it
      const { data: last } = await db.from('conversations').select(CONV_COLS).eq('customer_user_id', me.userId).order('last_message_at', { ascending: false }).limit(1).maybeSingle();
      if (last) conv = last;
    }
    if (!conv) {
      if (!create) return ok({ conversation: null, messages: [] });
      let name: string | null = null;
      if (!me.isAnonymous) {
        const { data: p } = await db.from('profiles').select('full_name').eq('id', me.userId).maybeSingle();
        name = p?.full_name ?? null;
      }
      const { data: created, error } = await db.from('conversations').insert({ customer_user_id: me.userId, customer_name: name, customer_email: me.isAnonymous ? null : me.email }).select(CONV_COLS).single();
      if (error) throw error;
      conv = created;
      await addEvent((conv as ChatConversation).id, 'created', 'customer', me.userId);
    }
    const { data: msgs } = await db.from('conversation_messages').select(MSG_COLS).eq('conversation_id', (conv as ChatConversation).id).order('created_at', { ascending: false }).limit(100);
    return ok({ conversation: conv, messages: (msgs ?? []).reverse() });
  });
}
