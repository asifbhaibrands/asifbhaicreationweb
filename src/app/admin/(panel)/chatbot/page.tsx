import { requirePageOwner } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { PageHeader } from '@/components/admin/page-header';
import { ChatbotClient } from '@/components/admin/chat/chatbot-client';
import { aiStatus } from '@/lib/ai/provider';
import { getChatSettings } from '@/lib/chat/server';

export const metadata = { title: 'Chatbot settings' };
export const dynamic = 'force-dynamic';

export default async function ChatbotPage() {
  await requirePageOwner();
  const settings = await getChatSettings();
  const { data: knowledge } = await createSupabaseAdmin().from('chatbot_knowledge').select('id,title,content,category,is_active').order('updated_at', { ascending: false });
  const st = aiStatus(settings);
  return (
    <>
      <PageHeader title="Chatbot" description="Configure the AI assistant, live support hours and what the assistant is allowed to know. Only the owner can see this page." />
      <ChatbotClient
        settings={{ ...settings }}
        knowledge={(knowledge ?? []) as { id: string; title: string; content: string; category: string; is_active: boolean }[]}
        env={{ keyPresent: st.keyPresent, configured: st.configured, provider: st.provider, model: st.model, baseUrlSet: !!process.env.AI_BASE_URL }}
      />
    </>
  );
}
