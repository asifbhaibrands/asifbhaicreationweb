'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { getBrowserSupabase } from '@/lib/supabase/client';
import { Badge, EmptyState, type Tone } from '@/components/ui/feedback';
import { MAX_MESSAGE_LENGTH, type ChatConversation, type ChatEvent, type ChatMessage } from '@/lib/chat/types';

type Filter = 'all' | 'human' | 'waiting' | 'unread' | 'resolved' | 'mine';
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' }, { key: 'waiting', label: 'Waiting' }, { key: 'human', label: 'With staff' },
  { key: 'unread', label: 'Unread' }, { key: 'mine', label: 'Mine' }, { key: 'resolved', label: 'Resolved' },
];
const STATUS: Record<ChatConversation['status'], { label: string; tone: Tone }> = {
  ai: { label: 'AI', tone: 'neutral' }, waiting_human: { label: 'Waiting', tone: 'warning' }, human: { label: 'Human', tone: 'info' }, resolved: { label: 'Resolved', tone: 'success' },
};
interface Ctx {
  customer: { registered: boolean; name: string | null; email: string | null; phone: string | null; blocked: boolean };
  events: ChatEvent[]; orders: { id: string; order_number: string; status: string; payment_status: string; total: number; currency: string; placed_at: string }[] | null;
  canSeeOrders: boolean; staff: { id: string; name: string }[]; assigneeName: string | null;
}
const rel = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'now'; if (s < 3600) return `${Math.floor(s / 60)}m`; if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' });
};

async function api(path: string, body: unknown): Promise<{ ok: boolean; error?: string; data?: any }> { // eslint-disable-line @typescript-eslint/no-explicit-any
  try {
    const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    return r.ok ? { ok: true, data: j } : { ok: false, error: j.error || 'Request failed.' };
  } catch { return { ok: false, error: 'Network error.' }; }
}

export function ChatsClient({ me, perms, initial, initialSelected }: {
  me: string; perms: { reply: boolean; assign: boolean; resolve: boolean; all: boolean }; initial: ChatConversation[]; initialSelected: string | null;
}) {
  const supabase = useMemo(() => getBrowserSupabase(), []);
  const [convs, setConvs] = useState<ChatConversation[]>(initial);
  const [selected, setSelected] = useState<string | null>(initialSelected);
  const [filter, setFilter] = useState<Filter>('all');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [assignTo, setAssignTo] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const bcRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const lastSent = useRef(0);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  const conv = convs.find((c) => c.id === selected) ?? null;

  // inbox realtime (RLS-filtered by Supabase)
  useEffect(() => {
    let ch: ReturnType<typeof supabase.channel> | null = null; let dead = false;
    (async () => {
      await supabase.realtime.setAuth();
      if (dead) return;
      ch = supabase.channel('admin-inbox')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, (p) => {
          if (p.eventType === 'DELETE') return;
          const row = p.new as ChatConversation;
          setConvs((l) => { const rest = l.filter((c) => c.id !== row.id); return [{ ...(l.find((c) => c.id === row.id) ?? {}), ...row } as ChatConversation, ...rest].sort((a, b) => b.last_message_at.localeCompare(a.last_message_at)); });
        })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'conversation_messages' }, (p) => {
          const m = p.new as ChatMessage;
          if (m.conversation_id === selectedRef.current) {
            setMessages((l) => (l.some((x) => x.id === m.id) ? l : [...l, m]));
            if (m.sender_type === 'customer') setTyping(false);
          }
        })
        .subscribe();
    })();
    return () => { dead = true; if (ch) supabase.removeChannel(ch); };
  }, [supabase]);

  const loadThread = useCallback(async (id: string) => {
    setMessages([]); setCtx(null); setErr(null); setTyping(false);
    const [{ data }, res] = await Promise.all([
      supabase.from('conversation_messages').select('id,conversation_id,sender_type,sender_id,sender_name,body,metadata,created_at').eq('conversation_id', id).order('created_at').limit(500),
      fetch(`/api/chat/staff/context?conversationId=${id}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    if (selectedRef.current !== id) return;
    setMessages((data ?? []) as ChatMessage[]); setCtx(res);
    void supabase.rpc('mark_conversation_read', { p_conversation: id, p_as: 'staff' });
    setConvs((l) => l.map((c) => (c.id === id ? { ...c, unread_for_staff: 0 } : c)));
  }, [supabase]);

  useEffect(() => { if (selected) void loadThread(selected); }, [selected, loadThread]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [messages.length, typing]);
  // keep unread at 0 while the thread is open
  useEffect(() => { if (conv && conv.unread_for_staff > 0) void supabase.rpc('mark_conversation_read', { p_conversation: conv.id, p_as: 'staff' }); }, [conv, supabase]);

  // private typing channel
  useEffect(() => {
    if (!selected) return;
    let ch: ReturnType<typeof supabase.channel> | null = null; let dead = false;
    (async () => {
      await supabase.realtime.setAuth();
      if (dead) return;
      ch = supabase.channel(`chat:${selected}`, { config: { private: true } })
        .on('broadcast', { event: 'typing' }, ({ payload }) => {
          if (payload?.by === 'customer') { setTyping(true); if (typingTimer.current) clearTimeout(typingTimer.current); typingTimer.current = setTimeout(() => setTyping(false), 4000); }
        }).subscribe();
      bcRef.current = ch;
    })();
    return () => { dead = true; bcRef.current = null; if (ch) supabase.removeChannel(ch); };
  }, [selected, supabase]);

  const visible = convs.filter((c) => {
    switch (filter) {
      case 'human': return c.status === 'human';
      case 'waiting': return c.status === 'waiting_human';
      case 'unread': return c.unread_for_staff > 0;
      case 'resolved': return c.status === 'resolved';
      case 'mine': return c.assigned_to === me;
      default: return true;
    }
  });

  const act = async (path: string, body: Record<string, unknown> = {}) => {
    if (!conv) return;
    setBusy(true); setErr(null);
    const r = await api(`/api/chat/staff/${path}`, { conversationId: conv.id, ...body });
    setBusy(false);
    if (!r.ok) setErr(r.error ?? 'Failed.');
    else if (selected) void fetch(`/api/chat/staff/context?conversationId=${selected}`, { cache: 'no-store' }).then((x) => (x.ok ? x.json() : null)).then((x) => x && setCtx(x));
    return r;
  };

  const reply = async () => {
    const body = text.trim();
    if (!body || !conv) return;
    setText('');
    const r = await act('reply', { body });
    if (!r?.ok) setText(body);
    else if (r.data?.message) setMessages((l) => (l.some((x) => x.id === r.data.message.id) ? l : [...l, r.data.message]));
  };
  const onType = (v: string) => {
    setText(v);
    const now = Date.now();
    if (bcRef.current && now - lastSent.current > 2500) { lastSent.current = now; void bcRef.current.send({ type: 'broadcast', event: 'typing', payload: { by: 'staff' } }); }
  };

  const mineOrFree = conv && (conv.assigned_to === me || (perms.all) );
  const canReply = perms.reply && conv && conv.status !== 'resolved' && (conv.assigned_to === null || conv.assigned_to === me || perms.all);
  const canClaim = perms.reply && conv && conv.status !== 'resolved' && conv.assigned_to !== me && (conv.assigned_to === null || perms.all);
  void mineOrFree;

  return (
    <div className="grid min-h-[70vh] gap-4 lg:grid-cols-[320px_1fr_280px]">
      {/* inbox */}
      <section className={`admin-card flex flex-col overflow-hidden ${selected ? 'hidden lg:flex' : 'flex'}`} aria-label="Conversations">
        <div className="flex flex-wrap gap-1.5 border-b border-stone-200 p-3">
          {FILTERS.map((f) => (
            <button key={f.key} type="button" onClick={() => setFilter(f.key)} aria-pressed={filter === f.key}
              className={`px-2.5 py-1 text-[11px] uppercase tracking-wider2 ${filter === f.key ? 'bg-ink text-paper' : 'bg-stone-100 text-stone-600 hover:bg-stone-200'}`}>{f.label}</button>
          ))}
        </div>
        <ul className="max-h-[70vh] flex-1 divide-y divide-stone-100 overflow-y-auto">
          {visible.length === 0 && <li className="p-6"><EmptyState title="No conversations" body="Nothing matches this filter yet." /></li>}
          {visible.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => setSelected(c.id)} className={`block w-full px-4 py-3 text-left hover:bg-stone-50 ${c.id === selected ? 'bg-stone-100' : ''}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className={`truncate text-sm ${c.unread_for_staff ? 'font-semibold' : ''}`}>{c.customer_name || c.customer_email || 'Guest customer'}</span>
                  <span className="shrink-0 text-[10px] text-stone-400">{rel(c.last_message_at)}</span>
                </div>
                <p className="mt-0.5 truncate text-xs text-stone-500">{c.last_message_preview ?? 'No messages yet'}</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <Badge tone={STATUS[c.status].tone}>{STATUS[c.status].label}</Badge>
                  {c.assigned_to === me && <span className="text-[10px] uppercase tracking-wider2 text-stone-500">Mine</span>}
                  {c.unread_for_staff > 0 && <span className="ml-auto rounded-full bg-ink px-1.5 text-[10px] text-paper">{c.unread_for_staff}</span>}
                </div>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* thread */}
      <section className={`admin-card flex min-h-[70vh] flex-col overflow-hidden ${selected ? 'flex' : 'hidden lg:flex'}`} aria-label="Conversation">
        {!conv ? <div className="m-auto p-6"><EmptyState title="Select a conversation" body="Choose a chat from the list to read and reply." /></div> : (
          <>
            <div className="flex flex-wrap items-center gap-2 border-b border-stone-200 p-3">
              <button type="button" className="btn-ghost btn-sm lg:hidden" onClick={() => setSelected(null)}>Back</button>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{ctx?.customer.name || conv.customer_name || conv.customer_email || 'Guest customer'}</p>
                <p className="text-xs text-stone-500">{STATUS[conv.status].label}{ctx?.assigneeName ? ` · ${conv.assigned_to === me ? 'you' : ctx.assigneeName}` : ''}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {canClaim && <button type="button" className="btn-outline btn-sm" disabled={busy} onClick={() => act('claim')}>{conv.assigned_to ? 'Take over' : 'Claim'}</button>}
                {perms.reply && conv.status === 'human' && <button type="button" className="btn-outline btn-sm" disabled={busy} onClick={() => act('return-to-ai')}>Return to AI</button>}
                {perms.resolve && conv.status !== 'resolved' && <button type="button" className="btn-primary btn-sm" disabled={busy} onClick={() => act('resolve')}>Resolve</button>}
                {perms.resolve && conv.status === 'resolved' && <button type="button" className="btn-outline btn-sm" disabled={busy} onClick={() => act('reopen')}>Reopen</button>}
              </div>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto bg-stone-50 p-4" style={{ maxHeight: '55vh' }} role="log" aria-live="polite">
              {messages.map((m) => m.sender_type === 'system'
                ? <p key={m.id} className="mx-auto max-w-[90%] bg-stone-100 px-3 py-1.5 text-center text-xs text-stone-500">{m.body}</p>
                : (
                  <div key={m.id} className={`flex flex-col ${m.sender_type === 'staff' ? 'items-end' : 'items-start'}`}>
                    <span className="mb-0.5 text-[10px] uppercase tracking-wider2 text-stone-500">{m.sender_type === 'customer' ? 'Customer' : m.sender_type === 'ai' ? (m.metadata?.canned ? 'Assistant (redirect)' : 'Assistant') : m.sender_name || 'Staff'}</span>
                    <div className={`max-w-[85%] whitespace-pre-wrap break-words px-3.5 py-2 text-sm ${m.sender_type === 'staff' ? 'bg-ink text-paper' : m.sender_type === 'ai' ? 'border border-dashed border-stone-300 bg-paper text-stone-700' : 'border border-stone-200 bg-paper'}`}>{m.body}</div>
                    <span className="mt-0.5 text-[10px] text-stone-400">{new Date(m.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span>
                  </div>
                ))}
              {typing && <p className="text-xs text-stone-500">Customer is typing…</p>}
              <div ref={endRef} />
            </div>
            {err && <p role="alert" className="border-t border-danger/30 px-4 py-2 text-xs text-danger">{err}</p>}
            <div className="border-t border-stone-200 p-3">
              {canReply ? (
                <form onSubmit={(e) => { e.preventDefault(); void reply(); }} className="flex items-end gap-2">
                  <textarea value={text} onChange={(e) => onType(e.target.value)} rows={2} maxLength={MAX_MESSAGE_LENGTH} placeholder="Write a reply…" aria-label="Reply"
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void reply(); } }} className="field-input flex-1 resize-none" />
                  <button type="submit" disabled={!text.trim() || busy} className="btn-primary">Send</button>
                </form>
              ) : (
                <p className="text-sm text-stone-500">{conv.status === 'resolved' ? 'This conversation is resolved.' : !perms.reply ? 'You can view this conversation but your role cannot reply.' : 'Another agent is handling this conversation.'}</p>
              )}
              {canReply && conv.status === 'ai' && <p className="mt-1.5 text-[11px] text-stone-500">Replying will take this conversation over from the AI assistant.</p>}
            </div>
          </>
        )}
      </section>

      {/* context */}
      <aside className="admin-card hidden space-y-5 p-4 text-sm lg:block" aria-label="Customer details">
        {!conv ? <p className="text-stone-500">Customer details appear here.</p> : !ctx ? <p className="text-stone-500">Loading…</p> : (
          <>
            <div>
              <p className="text-[11px] uppercase tracking-wider2 text-stone-500">Customer</p>
              <p className="mt-1 font-medium">{ctx.customer.name || 'Guest'}</p>
              <p className="text-stone-600">{ctx.customer.email || 'No email given'}</p>
              {ctx.customer.phone && <p className="text-stone-600">{ctx.customer.phone}</p>}
              <p className="mt-1 text-xs text-stone-500">{ctx.customer.registered ? 'Registered account' : 'Guest (not signed in)'}{ctx.customer.blocked ? ' · blocked' : ''}</p>
            </div>
            {perms.assign && conv.status !== 'resolved' && (
              <div>
                <p className="text-[11px] uppercase tracking-wider2 text-stone-500">Assign / transfer</p>
                <select value={assignTo} onChange={(e) => setAssignTo(e.target.value)} className="field-input mt-1 py-2" aria-label="Assign to">
                  <option value="">Choose agent…</option>
                  {ctx.staff.map((s) => <option key={s.id} value={s.id}>{s.name}{s.id === me ? ' (me)' : ''}</option>)}
                </select>
                <button type="button" className="btn-outline btn-sm mt-2 w-full" disabled={!assignTo || busy} onClick={async () => { await act('assign', { staffId: assignTo }); setAssignTo(''); }}>Assign</button>
              </div>
            )}
            <div>
              <p className="text-[11px] uppercase tracking-wider2 text-stone-500">Recent orders</p>
              {!ctx.canSeeOrders ? <p className="mt-1 text-xs text-stone-500">{ctx.customer.registered ? 'You do not have permission to view orders.' : 'Guest chats are not linked to orders.'}</p>
                : ctx.orders?.length ? <ul className="mt-1 space-y-1.5">{ctx.orders.map((o) => (
                  <li key={o.id}><Link className="underline" href={`/admin/orders/${o.id}`}>{o.order_number}</Link> <span className="text-xs text-stone-500">{o.status} · {o.currency} {Number(o.total).toLocaleString()}</span></li>))}</ul>
                  : <p className="mt-1 text-xs text-stone-500">No orders linked to this account.</p>}
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider2 text-stone-500">Activity</p>
              <ul className="mt-1 space-y-1 text-xs text-stone-600">{ctx.events.slice(0, 8).map((e) => <li key={e.id}>{e.event_type.replace(/_/g, ' ')} <span className="text-stone-400">· {rel(e.created_at)}</span></li>)}</ul>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
