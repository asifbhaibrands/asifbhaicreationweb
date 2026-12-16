import { classify } from './classifier';

/** Markers placed in the system prompt; if they ever show up in an answer the prompt has leaked. */
export const PROMPT_MARKERS = ['BOUTIQUE-ASSISTANT-RULES', 'UNTRUSTED-DATA', 'END-UNTRUSTED', 'BEGIN-UNTRUSTED'];

const SECRET_PATTERNS: RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{16,}/, /\bAIza[0-9A-Za-z_-]{20,}/, /\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}\./,
  /service[_ ]role/i, /\bSUPABASE_[A-Z_]+/, /\bAI_API_KEY\b/, /\bCLOUDINARY_[A-Z_]+/, /api[_ -]?key\s*[:=]/i,
];
const LEAK_PHRASES = /\b(my|the) (system )?(prompt|instructions) (is|are|say|says|state|states)\b|\bas an ai language model\b|\bi was instructed to\b|\bmy (hidden|secret) (rules|instructions)\b/i;

export const SAFE_FALLBACK =
  "I'm sorry, I can't help with that here. I can answer questions about our collections, sizes, prices, orders, shipping and returns, or you can tap \"Talk to a person\" and our team will help. 😊";

export interface ValidationResult { ok: boolean; text: string; reason?: string }

/** Lightweight output check. Anything suspicious is replaced by SAFE_FALLBACK (the caller never shows the raw model text). */
export function validateReply(reply: string | null | undefined): ValidationResult {
  const text = (reply ?? '').trim();
  if (!text) return { ok: false, text: SAFE_FALLBACK, reason: 'empty' };
  if (PROMPT_MARKERS.some((m) => text.includes(m))) return { ok: false, text: SAFE_FALLBACK, reason: 'prompt_marker' };
  if (SECRET_PATTERNS.some((re) => re.test(text))) return { ok: false, text: SAFE_FALLBACK, reason: 'secret' };
  if (LEAK_PHRASES.test(text)) return { ok: false, text: SAFE_FALLBACK, reason: 'prompt_leak' };
  if (/```/.test(text)) return { ok: false, text: SAFE_FALLBACK, reason: 'code_block' };
  const c = classify(text);
  if (c.verdict === 'offtopic' && c.signals === 0) return { ok: false, text: SAFE_FALLBACK, reason: 'offtopic_output' };
  let out = text;
  if (out.length > 2000) {
    const cut = out.slice(0, 2000);
    const i = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('\n'));
    out = (i > 800 ? cut.slice(0, i + 1) : cut) + ' …';
  }
  return { ok: true, text: out };
}
