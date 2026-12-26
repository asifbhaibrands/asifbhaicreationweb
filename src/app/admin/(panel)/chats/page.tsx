import { requirePageStaff, hasPermission } from '@/lib/auth/guards';
import { createSupabaseServer } from '@/lib/supabase/server';
import { PageHeader } from '@/components/admin/page-header';
import { Alert } from '@/components/ui/feedback';
import { ChatsClient } from '@/components/admin/chat/chats-client';
import { SUPPORT_PERMISSIONS, type ChatConversation } from '@/lib/chat/types';
import { CONV_COLS } from '@/lib/chat/server';

export const metadata = { title: 'Chats' };
export const dynamic = 'force-dynamic';

export default async function ChatsPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const ctx = await requirePageStaff([...SUPPORT_PERMISSIONS]);
  const { c } = await searchParams;
  // RLS (can_access_conversation) decides what this staff member can see
  const supabase = await createSupabaseServer();
  const { data, error } = await supabase.from('conversations').select(CONV_COLS).order('last_message_at', { ascending: false }).limit(200);
  if (error) console.error('[chats] conversations failed to load', { code: error.code, message: error.message });
  const perms = {
    reply: hasPermission(ctx, 'reply_to_chats'),
    assign: hasPermission(ctx, 'assign_conversations'),
    resolve: hasPermission(ctx, 'resolve_conversations'),
    all: hasPermission(ctx, 'manage_chats'),
  };
  return (
    <>
      <PageHeader title="Chats" description="Live customer conversations. Customers are handled by the AI assistant until they ask for a person." />
      {error && <Alert tone="danger" className="mb-4">Conversations could not be loaded. Please check the server logs.</Alert>}
      <ChatsClient me={ctx.userId} perms={perms} initial={(data ?? []) as ChatConversation[]} initialSelected={c && /^[0-9a-f-]{36}$/.test(c) ? c : null} />
    </>
  );
}
