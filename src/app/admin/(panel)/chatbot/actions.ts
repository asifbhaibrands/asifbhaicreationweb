'use server';
import { revalidatePath } from 'next/cache';
import { requireOwner } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { runAction, UserError } from '@/lib/actions';
import { audit } from '@/lib/audit';
import { rateLimit, clientIp } from '@/lib/rate-limit';
import { chatbotSettingsInput, knowledgeInput, testAiInput } from '@/lib/validation/chat';
import { getChatSettings } from '@/lib/chat/server';
import { runAssistant } from '@/lib/ai/pipeline';
import { z } from 'zod';

export async function saveChatbotSettings(input: unknown) {
  return runAction(async () => {
    const ctx = await requireOwner();
    const v = chatbotSettingsInput.parse(input);
    const { error } = await createSupabaseAdmin().from('chatbot_settings').update({ ...v, updated_by: ctx.userId }).eq('id', true);
    if (error) throw error;
    await audit(ctx, 'chatbot.settings_update', 'chatbot_settings', 'singleton', { ai_provider: v.ai_provider, ai_model: v.ai_model, enabled: v.chatbot_enabled, ai_enabled: v.ai_enabled });
    revalidatePath('/admin/chatbot');
  }, 'Chatbot settings saved.');
}

export async function saveKnowledge(input: unknown) {
  return runAction(async () => {
    const ctx = await requireOwner();
    const v = knowledgeInput.parse(input);
    const db = createSupabaseAdmin();
    const row = { title: v.title, content: v.content, category: v.category || 'general', is_active: v.is_active };
    const q = v.id ? db.from('chatbot_knowledge').update(row).eq('id', v.id) : db.from('chatbot_knowledge').insert({ ...row, created_by: ctx.userId });
    const { error } = await q;
    if (error) throw error;
    await audit(ctx, v.id ? 'chatbot.knowledge_update' : 'chatbot.knowledge_create', 'chatbot_knowledge', v.id ?? null, { title: v.title });
    revalidatePath('/admin/chatbot');
  }, 'Knowledge saved.');
}

export async function deleteKnowledge(id: string) {
  return runAction(async () => {
    const ctx = await requireOwner();
    const uid = z.string().uuid().parse(id);
    const { error } = await createSupabaseAdmin().from('chatbot_knowledge').delete().eq('id', uid);
    if (error) throw error;
    await audit(ctx, 'chatbot.knowledge_delete', 'chatbot_knowledge', uid);
    revalidatePath('/admin/chatbot');
  }, 'Entry deleted.');
}

/** Runs the exact production pipeline (classifier -> knowledge -> model -> validation) without creating a conversation. */
export async function testAi(input: unknown) {
  return runAction(async () => {
    const ctx = await requireOwner();
    const { message } = testAiInput.parse(input);
    if (!(await rateLimit(`chat:test:${ctx.userId}`, 10, 60))) throw new UserError('Please wait a minute before testing again.');
    const settings = await getChatSettings();
    const r = await runAssistant({ text: message, history: [], settings, user: null, ip: await clientIp() });
    return { kind: r.kind, text: r.text, verdict: r.classification.verdict, topic: r.classification.topic ?? null, reason: r.reason ?? null };
  });
}
