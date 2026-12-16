import 'server-only';
import { classify, cannedReplyFor, resolveAmbiguous, REPLY_CLARIFY, type Classification } from './classifier';
import { validateReply, SAFE_FALLBACK } from './validate';
import { resolveAi, generate } from './provider';
import { buildKnowledge } from './knowledge';
import { buildSystemPrompt } from './prompt';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import type { ChatbotSettings } from '@/lib/chat/types';

export type ReplyKind = 'canned' | 'ai' | 'fallback' | 'unavailable';
export interface AssistantResult { kind: ReplyKind; text: string; classification: Classification; reason?: string }

export const TEXT_UNAVAILABLE = "Our AI assistant isn't available right now, so a member of our team will help you personally. Tap \"Talk to a person\" and leave your question; we'll reply here.";
export const TEXT_AI_FAILED = "I'm having trouble answering right now. Please try again in a moment, or tap \"Talk to a person\" and our team will help you. 😊";
export const TEXT_CAP = 'We have covered a lot in this chat! To make sure you get the best help, please tap "Talk to a person" and our team will take it from here.';

export interface AssistantInput {
  text: string;
  /** earlier customer/ai turns, oldest first */
  history: { role: 'customer' | 'ai'; body: string }[];
  settings: ChatbotSettings;
  user: { id: string; isAnonymous: boolean } | null;
  ip: string;
}

/** The single pipeline used by real conversations AND the owner's "Test AI" panel: classify -> (canned | knowledge -> model -> validate). */
export async function runAssistant(inp: AssistantInput): Promise<AssistantResult> {
  const classification = classify(inp.text);
  const prevCustomer = inp.history.filter((h) => h.role === 'customer').map((h) => h.body);

  if (classification.verdict === 'offtopic' || classification.verdict === 'injection') {
    return { kind: 'canned', text: cannedReplyFor(classification), classification, reason: classification.topic };
  }
  if (classification.verdict === 'ambiguous' && resolveAmbiguous(inp.text, prevCustomer) === 'clarify') {
    return { kind: 'canned', text: REPLY_CLARIFY, classification, reason: 'ambiguous' };
  }

  const ai = resolveAi(inp.settings);
  if (!ai || !inp.settings.ai_enabled) return { kind: 'unavailable', text: TEXT_UNAVAILABLE, classification, reason: 'not_configured' };

  try {
    const { data: bs } = await createSupabaseAdmin().from('business_settings').select('general').eq('id', true).maybeSingle();
    const g = (bs?.general ?? {}) as Record<string, string>;
    const knowledge = await buildKnowledge({ question: inp.text, recentCustomerText: prevCustomer, settings: inp.settings, user: inp.user, ip: inp.ip });
    const system = buildSystemPrompt({ settings: inp.settings, businessName: g.business_name || 'the boutique', knowledge: knowledge.text });
    const msgs = [
      ...inp.history.slice(-10).map((h) => ({ role: (h.role === 'ai' ? 'assistant' : 'user') as 'user' | 'assistant', content: h.body })),
      { role: 'user' as const, content: inp.text },
    ];
    const raw = await generate(ai, system, msgs);
    const v = validateReply(raw);
    return v.ok ? { kind: 'ai', text: v.text, classification } : { kind: 'fallback', text: SAFE_FALLBACK, classification, reason: `blocked:${v.reason}` };
  } catch (e) {
    console.error('[chat-ai] failed:', (e as Error).message);
    return { kind: 'fallback', text: TEXT_AI_FAILED, classification, reason: 'provider_error' };
  }
}
