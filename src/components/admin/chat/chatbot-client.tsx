'use client';
import { useState, useTransition } from 'react';
import { Field, Input, Textarea, Select, Switch } from '@/components/ui/form';
import { Alert, Badge } from '@/components/ui/feedback';
import { useToast } from '@/components/ui/toast';
import { DAY_KEYS, type DayKey } from '@/lib/chat/hours';
import { KNOWLEDGE_SOURCE_KEYS, type ChatbotSettings } from '@/lib/chat/types';
import { saveChatbotSettings, saveKnowledge, deleteKnowledge, testAi } from '@/app/admin/(panel)/chatbot/actions';

type K = { id: string; title: string; content: string; category: string; is_active: boolean };
const DAY_LABEL: Record<DayKey, string> = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
const SOURCE_LABEL: Record<string, string> = { products: 'Products, variants and live stock', categories: 'Categories', policies: 'Shipping, returns, refunds, payment methods', faqs: 'FAQs (website content)', contact: 'Contact details and address', custom: 'Custom knowledge entries (below)' };

export function ChatbotClient({ settings, knowledge, env }: { settings: ChatbotSettings & Record<string, unknown>; knowledge: K[]; env: { keyPresent: boolean; configured: boolean; provider: string; model: string; baseUrlSet: boolean } }) {
  const { toast } = useToast();
  const [s, setS] = useState<ChatbotSettings>(settings);
  const [pending, start] = useTransition();
  const set = <T extends keyof ChatbotSettings>(k: T, v: ChatbotSettings[T]) => setS((o) => ({ ...o, [k]: v }));

  const save = () => start(async () => {
    const payload = { ...s, max_ai_messages_per_conversation: Number(s.max_ai_messages_per_conversation) };
    const r = await saveChatbotSettings(payload);
    if (r.ok) toast(r.message ?? 'Saved'); else toast(r.error + (r.fieldErrors ? ' ' + Object.values(r.fieldErrors).flat().join(' ') : ''), 'error');
  });

  return (
    <div className="space-y-6">
      <section className="admin-card space-y-3 p-5">
        <h2 className="font-display text-lg">AI connection status</h2>
        <div className="flex flex-wrap gap-2">
          <Badge tone={env.keyPresent ? 'success' : 'danger'}>AI_API_KEY {env.keyPresent ? 'present' : 'missing'}</Badge>
          <Badge tone={env.configured ? 'success' : 'warning'}>{env.configured ? `Ready: ${env.provider} / ${env.model}` : 'Model not set'}</Badge>
          {env.baseUrlSet && <Badge tone="info">Custom AI_BASE_URL</Badge>}
        </div>
        {!env.configured && <Alert tone="warning">The AI is not ready, so customers are told our team will help them personally. Set the <code>AI_API_KEY</code> environment variable on the server and choose a model below (or set <code>AI_MODEL</code>). The key is never stored in the database or shown here.</Alert>}
      </section>

      <section className="admin-card space-y-4 p-5">
        <h2 className="font-display text-lg">General</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Switch checked={s.chatbot_enabled} onChange={(v) => set('chatbot_enabled', v)} label="Show chat on the storefront" />
          <Switch checked={s.ai_enabled} onChange={(v) => set('ai_enabled', v)} label="AI assistant enabled" />
          <Switch checked={s.ai_auto_response} onChange={(v) => set('ai_auto_response', v)} label="AI answers automatically" />
          <Switch checked={s.live_support_enabled} onChange={(v) => set('live_support_enabled', v)} label="Live support (talk to a person) enabled" />
        </div>
        <Field label="Welcome message" htmlFor="welcome"><Textarea id="welcome" rows={2} value={s.welcome_message} onChange={(e) => set('welcome_message', e.target.value)} /></Field>
        <Field label="Handover message" htmlFor="handover" hint="Shown when a customer asks for a person during support hours."><Textarea id="handover" rows={2} value={s.handover_message} onChange={(e) => set('handover_message', e.target.value)} /></Field>
        <Field label="Offline message" htmlFor="offline" hint="Shown outside support hours."><Textarea id="offline" rows={2} value={s.offline_message} onChange={(e) => set('offline_message', e.target.value)} /></Field>
        <Field label="Max AI replies per conversation" htmlFor="max" hint="After this the customer is offered a person (5-500)."><Input id="max" type="number" min={5} max={500} value={s.max_ai_messages_per_conversation} onChange={(e) => set('max_ai_messages_per_conversation', Number(e.target.value))} /></Field>
      </section>

      <section className="admin-card space-y-4 p-5">
        <h2 className="font-display text-lg">AI behaviour</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Provider" htmlFor="prov">
            <Select id="prov" value={s.ai_provider} onChange={(e) => set('ai_provider', e.target.value as ChatbotSettings['ai_provider'])}>
              <option value="openai-compatible">OpenAI-compatible (OpenAI, Groq, OpenRouter, ...)</option><option value="anthropic">Anthropic</option><option value="gemini">Google Gemini</option>
            </Select>
          </Field>
          <Field label="Model" htmlFor="model" hint="Leave empty to use the AI_MODEL environment variable.">
            <Input id="model" value={s.ai_model} maxLength={120} onChange={(e) => set('ai_model', e.target.value)} placeholder="e.g. your provider's model id" />
          </Field>
        </div>
        <Field label="Personality" htmlFor="pers"><Textarea id="pers" rows={2} value={s.ai_personality} onChange={(e) => set('ai_personality', e.target.value)} /></Field>
        <Field label="Extra instructions" htmlFor="instr" hint="Style and business guidance only. The boutique-only rules and safety rules cannot be overridden."><Textarea id="instr" rows={4} value={s.ai_instructions} onChange={(e) => set('ai_instructions', e.target.value)} /></Field>
        <div>
          <p className="field-label">Knowledge the assistant may use</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {KNOWLEDGE_SOURCE_KEYS.map((k) => <Switch key={k} checked={s.knowledge_sources[k]} onChange={(v) => set('knowledge_sources', { ...s.knowledge_sources, [k]: v })} label={SOURCE_LABEL[k]} />)}
          </div>
        </div>
      </section>

      <section className="admin-card space-y-4 p-5">
        <h2 className="font-display text-lg">Support hours</h2>
        <Field label="Timezone" htmlFor="tz" hint="IANA name, e.g. Asia/Karachi"><Input id="tz" value={s.support_timezone} onChange={(e) => set('support_timezone', e.target.value)} /></Field>
        <div className="space-y-2">
          {DAY_KEYS.map((d) => {
            const h = s.support_hours[d];
            const upd = (p: Partial<typeof h>) => set('support_hours', { ...s.support_hours, [d]: { ...h, ...p } });
            return (
              <div key={d} className="flex flex-wrap items-center gap-3">
                <span className="w-24 text-sm">{DAY_LABEL[d]}</span>
                <Switch checked={!h.closed} onChange={(v) => upd({ closed: !v })} label={h.closed ? 'Closed' : 'Open'} />
                <input type="time" aria-label={`${DAY_LABEL[d]} opens`} className="field-input w-32 py-2" value={h.open} disabled={h.closed} onChange={(e) => upd({ open: e.target.value })} />
                <span className="text-stone-400">to</span>
                <input type="time" aria-label={`${DAY_LABEL[d]} closes`} className="field-input w-32 py-2" value={h.close} disabled={h.closed} onChange={(e) => upd({ close: e.target.value })} />
              </div>
            );
          })}
        </div>
      </section>

      <div className="flex justify-end"><button type="button" className="btn-primary" disabled={pending} onClick={save}>{pending ? 'Saving…' : 'Save settings'}</button></div>

      <KnowledgeManager items={knowledge} />
      <TestPanel />
    </div>
  );
}

function KnowledgeManager({ items }: { items: K[] }) {
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const empty = { id: undefined as string | undefined, title: '', content: '', category: 'general', is_active: true };
  const [f, setF] = useState(empty);
  const submit = () => start(async () => {
    const r = await saveKnowledge(f);
    if (r.ok) { toast('Saved'); setF(empty); } else toast(r.error, 'error');
  });
  return (
    <section className="admin-card space-y-4 p-5">
      <h2 className="font-display text-lg">Custom knowledge</h2>
      <p className="text-sm text-stone-500">Extra facts the assistant may use (for example care instructions, bridal order lead times, store visit tips). Only add information you want customers to see.</p>
      <div className="space-y-3 border border-stone-200 p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Title" htmlFor="kt"><Input id="kt" value={f.title} maxLength={160} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
          <Field label="Category" htmlFor="kc"><Input id="kc" value={f.category} maxLength={60} onChange={(e) => setF({ ...f, category: e.target.value })} /></Field>
        </div>
        <Field label="Content" htmlFor="kb" hint={`${f.content.length}/8000`}><Textarea id="kb" rows={4} maxLength={8000} value={f.content} onChange={(e) => setF({ ...f, content: e.target.value })} /></Field>
        <Switch checked={f.is_active} onChange={(v) => setF({ ...f, is_active: v })} label="Active" />
        <div className="flex gap-2">
          <button type="button" className="btn-primary btn-sm" disabled={pending || !f.title.trim() || !f.content.trim()} onClick={submit}>{f.id ? 'Update entry' : 'Add entry'}</button>
          {f.id && <button type="button" className="btn-ghost btn-sm" onClick={() => setF(empty)}>Cancel edit</button>}
        </div>
      </div>
      {items.length === 0 ? <p className="text-sm text-stone-500">No custom entries yet.</p> : (
        <ul className="divide-y divide-stone-100 border border-stone-200">
          {items.map((k) => (
            <li key={k.id} className="flex flex-wrap items-start justify-between gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{k.title} <Badge tone={k.is_active ? 'success' : 'neutral'}>{k.is_active ? 'Active' : 'Off'}</Badge></p>
                <p className="mt-0.5 line-clamp-2 text-xs text-stone-500">{k.content}</p>
              </div>
              <div className="flex gap-2">
                <button type="button" className="btn-outline btn-sm" onClick={() => { setF({ ...k }); window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }); }}>Edit</button>
                <button type="button" className="btn-danger btn-sm" disabled={pending} onClick={() => { if (confirm(`Delete "${k.title}"?`)) start(async () => { const r = await deleteKnowledge(k.id); toast(r.ok ? 'Deleted' : r.error, r.ok ? 'success' : 'error'); }); }}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function TestPanel() {
  const [msg, setMsg] = useState('');
  const [pending, start] = useTransition();
  const [res, setRes] = useState<{ kind: string; text: string; verdict: string; topic: string | null; reason: string | null } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const run = () => start(async () => {
    setErr(null); setRes(null);
    const r = await testAi({ message: msg });
    if (r.ok) setRes(r.data); else setErr(r.error);
  });
  return (
    <section className="admin-card space-y-3 p-5">
      <h2 className="font-display text-lg">Test the assistant</h2>
      <p className="text-sm text-stone-500">Runs the same pipeline as real chats (topic check, live knowledge, model, response validation) using the <strong>saved</strong> settings. No conversation is created. Limited to 10 tests per minute.</p>
      <div className="flex gap-2">
        <input className="field-input flex-1" value={msg} maxLength={1000} onChange={(e) => setMsg(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && msg.trim() && run()} placeholder='Try: "Do you have lawn suits in blue?" or "Tell me a joke"' aria-label="Test message" />
        <button type="button" className="btn-primary" disabled={pending || !msg.trim()} onClick={run}>{pending ? 'Testing…' : 'Test'}</button>
      </div>
      {err && <Alert tone="danger">{err}</Alert>}
      {res && (
        <div className="space-y-2 border border-stone-200 p-4">
          <div className="flex flex-wrap gap-2 text-xs">
            <Badge tone={res.kind === 'ai' ? 'success' : res.kind === 'canned' ? 'info' : 'warning'}>{res.kind === 'ai' ? 'AI answer' : res.kind === 'canned' ? 'Predefined reply (AI not called)' : res.kind === 'unavailable' ? 'AI not configured' : 'Fallback'}</Badge>
            <Badge>Topic check: {res.verdict}{res.topic ? ` (${res.topic})` : ''}</Badge>
            {res.reason && <Badge>{res.reason}</Badge>}
          </div>
          <p className="whitespace-pre-wrap text-sm">{res.text}</p>
        </div>
      )}
    </section>
  );
}
