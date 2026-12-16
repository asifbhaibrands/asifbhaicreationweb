import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { handle, ok, requireCustomer, ownConversation } from '@/lib/chat/server';
import { idInput } from '@/lib/validation/chat';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  return handle(async () => {
    const me = await requireCustomer();
    const { conversationId } = idInput.parse(await req.json());
    await ownConversation(conversationId, me.userId);
    await createSupabaseAdmin().from('conversations').update({ unread_for_customer: 0 }).eq('id', conversationId).eq('customer_user_id', me.userId);
    return ok({ ok: true });
  });
}
