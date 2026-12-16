'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getBrowserSupabase } from '@/lib/supabase/client';
import { MAX_MESSAGE_LENGTH, type ChatConversation, type ChatMessage, type ChatPublicConfig } from '@/lib/chat/types';

const timeFmt = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const dayFmt = (iso: string) => new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' });

async function post<T>(url: string, body: unknown): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: json.error || 'Something went wrong. Please try again.' };
    return { ok: true, data: json as T };
  } catch {
    return { ok: false, error: 'You appear to be offline. Please check your connection.' };
  }
}

export function ChatWidget() {
  const supabase = useMemo(() => getBrowserSupabase(), []);
  const [config, setConfig] = useState<ChatPublicConfig | null>(null);
  const [open, setOpen] = useState(false);
  const [conv, setConv] = useState<ChatConversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [staffTyping, setStaffTyping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showHandover, setShowHandover] = useState(false);
  const [hName, setHName] = useState('');
  const [hEmail, setHEmail] = useState('');
  const [isGuest, setIsGuest] = useState(true);
  const endRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSent = useRef(0);
  const bcRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const openRef = useRef(open);
  openRef.current = open;

  const addMessages = useCallback((list: ChatMessage[]) => {
    setMessages((prev) => {
      const map = new Map(prev.map((m) => [m.id, m]));
      list.forEach((m) => map.set(m.id, m));
      return [...map.values()].sort((a, b) => a.created_at.localeCompare(b.created_at));
    });
  }, []);

  // public config (safe fields only)
  useEffect(() => {
    let alive = true;
    fetch('/api/chat/config', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((c) => alive && c && setConfig(c)).catch(() => {});
    const t = setInterval(() => fetch('/api/chat/config', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((c) => alive && c && setConfig(c)).catch(() => {}), 5 * 60_000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  const loadConversation = useCallback(async (create: boolean) => {
    const r = await post<{ conversation: ChatConversation | null; messages: ChatMessage[] }>('/api/chat/conversation', { create });
    if (!r.ok) { if (create) setError(r.error); return null; }
    setConv(r.data.conversation);
    setMessages(r.data.messages);
    return r.data.conversation;
  }, []);

  // session persistence: if this browser already has a session, silently restore its conversation (no creation) for the unread badge
  useEffect(() => {
    if (!config?.chatbotEnabled) return;
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        setIsGuest(Boolean((data.session.user as { is_anonymous?: boolean }).is_anonymous));
        void loadConversation(false);
      }
    });
  }, [config?.chatbotEnabled, supabase, loadConversation]);

  // realtime: messages + conversation row (RLS-filtered) and private broadcast channel for typing
  const convId = conv?.id;
  useEffect(() => {
    if (!convId) return;
    let cancelled = false;
    let rt: ReturnType<typeof supabase.channel> | null = null;
    let bc: ReturnType<typeof supabase.channel> | null = null;
    (async () => {
      await supabase.realtime.setAuth();
      if (cancelled) return;
      rt = supabase.channel(`cust-${convId}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'conversation_messages', filter: `conversation_id=eq.${convId}` }, (p) => {
          const m = p.new as ChatMessage;
          addMessages([m]);
          if (m.sender_type === 'staff') setStaffTyping(false);
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'conversations', filter: `id=eq.${convId}` }, (p) => {
          setConv((c) => (c ? { ...c, ...(p.new as Partial<ChatConversation>) } : c));
        })
        .subscribe();
      bc = supabase.channel(`chat:${convId}`, { config: { private: true } })
        .on('broadcast', { event: 'typing' }, ({ payload }) => {
          if (payload?.by === 'staff') {
            setStaffTyping(true);
            if (typingTimer.current) clearTimeout(typingTimer.current);
            typingTimer.current = setTimeout(() => setStaffTyping(false), 4000);
          }
        })
        .subscribe();
      bcRef.current = bc;
    })();
    return () => { cancelled = true; if (rt) supabase.removeChannel(rt); if (bc) supabase.removeChannel(bc); bcRef.current = null; };
  }, [convId, supabase, addMessages]);

  // mark read while open
  const unread = conv?.unread_for_customer ?? 0;
  useEffect(() => {
    if (open && convId && unread > 0) {
      void post('/api/chat/read', { conversationId: convId });
      setConv((c) => (c ? { ...c, unread_for_customer: 0 } : c));
    }
  }, [open, convId, unread, messages.length]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages.length, thinking, staffTyping, open]);

  const openChat = useCallback(async () => {
    setOpen(true);
    setError(null);
    if (conv) { setTimeout(() => taRef.current?.focus(), 50); return; }
    setLoading(true);
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      const { error: e } = await supabase.auth.signInAnonymously();
      if (e) { setLoading(false); setError('Chat could not start. Please try again in a moment, or contact us through the contact page.'); return; }
      setIsGuest(true);
    }
    await loadConversation(true);
    setLoading(false);
    setTimeout(() => taRef.current?.focus(), 50);
  }, [conv, supabase, loadConversation]);

  const close = useCallback(() => { setOpen(false); setTimeout(() => btnRef.current?.focus(), 30); }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, close]);

  const send = async () => {
    const text = input.trim();
    if (!text || busy || !conv) return;
    if (text.length > MAX_MESSAGE_LENGTH) { setError(`Messages can be up to ${MAX_MESSAGE_LENGTH} characters.`); return; }
    setBusy(true); setError(null); setInput('');
    const waitingForAi = conv.status === 'ai' || conv.status === 'resolved';
    setThinking(waitingForAi);
    const r = await post<{ messages: ChatMessage[]; status: ChatConversation['status'] }>('/api/chat/message', { conversationId: conv.id, body: text });
    setThinking(false); setBusy(false);
    if (!r.ok) { setError(r.error); setInput(text); return; }
    addMessages(r.data.messages);
    setConv((c) => (c ? { ...c, status: r.data.status } : c));
    taRef.current?.focus();
  };

  const requestPerson = async () => {
    if (!conv) return;
    if (isGuest && !showHandover && !conv.customer_email) { setShowHandover(true); return; }
    setBusy(true); setError(null);
    const r = await post<{ conversation: ChatConversation; messages: ChatMessage[] }>('/api/chat/handover', { conversationId: conv.id, name: hName || undefined, email: hEmail || undefined });
    setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    setShowHandover(false);
    addMessages(r.data.messages);
    if (r.data.conversation) setConv(r.data.conversation);
  };

  const onType = (v: string) => {
    setInput(v);
    const now = Date.now();
    if (bcRef.current && now - lastTypingSent.current > 2500) {
      lastTypingSent.current = now;
      void bcRef.current.send({ type: 'broadcast', event: 'typing', payload: { by: 'customer' } });
    }
  };

  if (!config?.chatbotEnabled) return null;
  const human = conv?.status === 'human' || conv?.status === 'waiting_human';
  const canAskPerson = config.liveSupportEnabled && !human;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() => (open ? close() : void openChat())}
        aria-label={open ? 'Close chat' : unread > 0 ? `Open chat, ${unread} unread messages` : 'Open chat'}
        aria-expanded={open}
        className="fixed bottom-24 right-4 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-ink text-paper shadow-lg ring-1 ring-black/10 transition hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 5h16v11H9l-5 4V5z" /></svg>
        {!open && unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-medium text-paper">{unread > 9 ? '9+' : unread}</span>
        )}
      </button>

      {open && (
        <div role="dialog" aria-label={`Chat with ${config.businessName}`} className="fixed inset-0 z-50 flex flex-col bg-paper shadow-2xl sm:inset-auto sm:bottom-40 sm:right-4 sm:h-[min(620px,calc(100vh-11rem))] sm:w-[380px] sm:border sm:border-stone-200">
          <header className="flex items-center justify-between border-b border-stone-200 bg-ink px-4 py-3 text-paper">
            <div>
              <p className="text-[11px] uppercase tracking-widest2">{config.businessName}</p>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-stone-300">
                <span className={`inline-block h-1.5 w-1.5 rounded-full ${config.online ? 'bg-emerald-400' : 'bg-stone-400'}`} aria-hidden />
                {config.liveSupportEnabled ? (config.online ? 'Team online' : 'Team offline') : 'Assistant'}
                {conv?.status === 'human' && ' · talking to our team'}
                {conv?.status === 'waiting_human' && ' · waiting for our team'}
              </p>
            </div>
            <button type="button" onClick={close} aria-label="Close chat" className="p-2 text-paper/80 hover:text-paper">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto bg-stone-50 px-4 py-4" role="log" aria-live="polite" aria-label="Conversation">
            <Bubble who="ai" name="Assistant" time={null}>{config.welcomeMessage}</Bubble>
            {!config.online && config.liveSupportEnabled && <p className="text-center text-[11px] text-stone-500">{config.offlineMessage}</p>}
            {loading && <p className="text-center text-xs text-stone-500">Starting chat…</p>}
            {messages.map((m, i) => {
              const showDay = i === 0 || dayFmt(messages[i - 1].created_at) !== dayFmt(m.created_at);
              return (
                <div key={m.id}>
                  {showDay && <p className="my-2 text-center text-[10px] uppercase tracking-wider2 text-stone-400">{dayFmt(m.created_at)}</p>}
                  {m.sender_type === 'system'
                    ? <p className="mx-auto max-w-[90%] bg-stone-100 px-3 py-2 text-center text-xs text-stone-600">{m.body}</p>
                    : <Bubble who={m.sender_type === 'customer' ? 'me' : m.sender_type === 'staff' ? 'staff' : 'ai'} name={m.sender_type === 'staff' ? m.sender_name || 'Our team' : m.sender_type === 'ai' ? 'Assistant' : undefined} time={m.created_at}>{m.body}</Bubble>}
                </div>
              );
            })}
            {(thinking || staffTyping) && (
              <div className="flex items-center gap-2 text-xs text-stone-500" aria-label={staffTyping ? 'Our team is typing' : 'Assistant is typing'}>
                <span className="flex gap-1" aria-hidden>{[0, 1, 2].map((d) => <span key={d} className="h-1.5 w-1.5 animate-pulse rounded-full bg-stone-400" style={{ animationDelay: `${d * 150}ms` }} />)}</span>
                {staffTyping ? 'Our team is typing…' : 'Assistant is thinking…'}
              </div>
            )}
            <div ref={endRef} />
          </div>

          {error && <p role="alert" className="border-t border-danger/30 bg-paper px-4 py-2 text-xs text-danger">{error}</p>}

          {showHandover && (
            <div className="space-y-2 border-t border-stone-200 bg-paper px-4 py-3">
              <p className="text-xs text-stone-600">Tell us how to reach you (optional) so we can follow up if you leave.</p>
              <input value={hName} onChange={(e) => setHName(e.target.value)} maxLength={120} placeholder="Your name" aria-label="Your name" className="field-input py-2" />
              <input value={hEmail} onChange={(e) => setHEmail(e.target.value)} maxLength={200} type="email" placeholder="Email" aria-label="Email" className="field-input py-2" />
              <div className="flex gap-2">
                <button type="button" className="btn-primary btn-sm flex-1" onClick={requestPerson} disabled={busy}>Request a person</button>
                <button type="button" className="btn-ghost btn-sm" onClick={() => setShowHandover(false)}>Cancel</button>
              </div>
            </div>
          )}

          <div className="border-t border-stone-200 bg-paper p-3">
            {canAskPerson && conv && !showHandover && (
              <button type="button" onClick={requestPerson} disabled={busy} className="mb-2 text-[11px] uppercase tracking-wider2 text-stone-600 underline-offset-4 hover:text-ink hover:underline">Talk to a person</button>
            )}
            <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="flex items-end gap-2">
              <textarea
                ref={taRef} value={input} rows={1} maxLength={MAX_MESSAGE_LENGTH + 200} disabled={!conv || loading}
                onChange={(e) => onType(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }}
                placeholder="Type your message…" aria-label="Message"
                className="field-input max-h-32 min-h-[44px] flex-1 resize-none py-3"
              />
              <button type="submit" disabled={!input.trim() || busy || !conv} className="btn-primary h-[44px] px-4" aria-label="Send message">Send</button>
            </form>
            {input.length > MAX_MESSAGE_LENGTH - 400 && <p className={`mt-1 text-right text-[10px] ${input.length > MAX_MESSAGE_LENGTH ? 'text-danger' : 'text-stone-500'}`}>{input.length}/{MAX_MESSAGE_LENGTH}</p>}
          </div>
        </div>
      )}
    </>
  );
}

function Bubble({ who, name, time, children }: { who: 'me' | 'ai' | 'staff'; name?: string; time: string | null; children: React.ReactNode }) {
  const mine = who === 'me';
  return (
    <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
      {name && <span className="mb-0.5 text-[10px] uppercase tracking-wider2 text-stone-500">{name}</span>}
      <div className={`max-w-[85%] whitespace-pre-wrap break-words px-3.5 py-2.5 text-sm leading-relaxed ${mine ? 'bg-ink text-paper' : who === 'staff' ? 'border border-ink bg-paper text-ink' : 'border border-stone-200 bg-paper text-ink'}`}>{children}</div>
      {time && <span className="mt-0.5 text-[10px] text-stone-400">{timeFmt(time)}</span>}
    </div>
  );
}
