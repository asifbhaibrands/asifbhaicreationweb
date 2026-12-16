import 'server-only';
import { aiEnv } from '@/lib/env';
import type { ChatbotSettings } from '@/lib/chat/types';

export type Provider = ChatbotSettings['ai_provider'];
export interface LlmMessage { role: 'user' | 'assistant'; content: string }
export interface ResolvedAi { provider: Provider; model: string; apiKey: string; baseUrl: string }

/**
 * Provider/model: the owner's explicit choice in chatbot_settings (a non-empty model) wins; otherwise env
 * AI_PROVIDER / AI_MODEL. The API key comes ONLY from env AI_API_KEY (never DB, never the browser).
 */
export function resolveAi(s: Pick<ChatbotSettings, 'ai_provider' | 'ai_model'>): ResolvedAi | null {
  const env = aiEnv();
  if (!env) return null;
  const dbModel = (s.ai_model || '').trim();
  const envProvider = ['openai-compatible', 'anthropic', 'gemini'].includes(env.provider) ? (env.provider as Provider) : 'openai-compatible';
  const provider = dbModel ? s.ai_provider : (process.env.AI_PROVIDER ? envProvider : s.ai_provider);
  const model = dbModel || env.model;
  if (!model) return null;
  return { provider, model, apiKey: env.apiKey, baseUrl: env.baseUrl };
}

export function aiStatus(s: Pick<ChatbotSettings, 'ai_provider' | 'ai_model'>) {
  const env = aiEnv();
  const r = resolveAi(s);
  return { keyPresent: !!env, configured: !!r, provider: r?.provider ?? s.ai_provider, model: r?.model ?? ((s.ai_model || env?.model) ?? '') };
}

const TIMEOUT_MS = 15_000;
const MAX_OUT_TOKENS = 500;
const MAX_INPUT_CHARS = 24_000;

/** Merge same-role neighbours and make sure the list starts with a user turn (Anthropic/Gemini require it). */
function normalise(messages: LlmMessage[]): LlmMessage[] {
  const out: LlmMessage[] = [];
  for (const m of messages) {
    const content = m.content.slice(0, 2000);
    if (!content.trim()) continue;
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.content += '\n' + content;
    else out.push({ role: m.role, content });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
}

async function once(url: string, init: RequestInit): Promise<{ status: number; json: unknown }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal, cache: 'no-store' });
    let json: unknown = null;
    try { json = await res.json(); } catch { /* non-JSON body */ }
    return { status: res.status, json };
  } finally {
    clearTimeout(timer);
  }
}

type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function build(ai: ResolvedAi, system: string, msgs: LlmMessage[]): { url: string; init: RequestInit; parse: (j: J) => string } {
  const json = { 'content-type': 'application/json' };
  if (ai.provider === 'anthropic') {
    return {
      url: (ai.baseUrl || 'https://api.anthropic.com') .replace(/\/$/, '') + '/v1/messages',
      init: { method: 'POST', headers: { ...json, 'x-api-key': ai.apiKey, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: ai.model, system, max_tokens: MAX_OUT_TOKENS, temperature: 0.3, messages: msgs }) },
      parse: (j) => (Array.isArray(j.content) ? j.content.map((c: J) => (c.type === 'text' ? c.text : '')).join('') : ''),
    };
  }
  if (ai.provider === 'gemini') {
    const base = (ai.baseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '');
    return {
      url: `${base}/models/${encodeURIComponent(ai.model)}:generateContent`,
      init: { method: 'POST', headers: { ...json, 'x-goog-api-key': ai.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: msgs.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
          generationConfig: { maxOutputTokens: MAX_OUT_TOKENS, temperature: 0.3 },
        }) },
      parse: (j) => (j.candidates?.[0]?.content?.parts ?? []).map((p: J) => p.text ?? '').join(''),
    };
  }
  const base = (ai.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
  return {
    url: `${base}/chat/completions`,
    init: { method: 'POST', headers: { ...json, authorization: `Bearer ${ai.apiKey}` },
      body: JSON.stringify({ model: ai.model, max_tokens: MAX_OUT_TOKENS, temperature: 0.3, messages: [{ role: 'system', content: system }, ...msgs] }) },
    parse: (j) => String(j.choices?.[0]?.message?.content ?? ''),
  };
}

export class AiError extends Error {
  constructor(message: string, public retryable = false) { super(message); }
}

/** Provider-agnostic text generation. 15s timeout, one retry on network/429/5xx. Throws AiError (message never contains secrets). */
export async function generate(ai: ResolvedAi, system: string, messages: LlmMessage[]): Promise<string> {
  const msgs = normalise(messages);
  if (!msgs.length) throw new AiError('no user message');
  const total = system.length + msgs.reduce((n, m) => n + m.content.length, 0);
  if (total > MAX_INPUT_CHARS) throw new AiError('prompt too large');
  const req = build(ai, system, msgs);
  let lastErr: AiError = new AiError('unknown');
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { status, json } = await once(req.url, req.init);
      if (status >= 200 && status < 300) {
        const text = req.parse((json ?? {}) as J).trim();
        if (!text) throw new AiError('empty response');
        return text;
      }
      lastErr = new AiError(`provider returned HTTP ${status}`, status === 429 || status >= 500);
    } catch (e) {
      if (e instanceof AiError) lastErr = e;
      else lastErr = new AiError((e as Error)?.name === 'AbortError' ? 'timeout' : 'network error', true);
    }
    if (!lastErr.retryable) break;
    await new Promise((r) => setTimeout(r, 400));
  }
  throw lastErr;
}
