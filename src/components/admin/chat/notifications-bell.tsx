'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/admin/icons';
import { getBrowserSupabase } from '@/lib/supabase/client';
import type { StaffNotification } from '@/lib/chat/types';
import { notificationFrom } from '@/lib/chat/realtime';

const COLS = 'id,recipient_id,type,conversation_id,title,body,read_at,created_at';

/** Realtime staff notifications (new chats, human requests, assignments). RLS limits rows to the signed-in recipient. */
export function NotificationsBell({ userId }: { userId: string }) {
  const supabase = useMemo(() => getBrowserSupabase(), []);
  const [items, setItems] = useState<StaffNotification[]>([]);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('staff_notifications').select(COLS).eq('recipient_id', userId).order('created_at', { ascending: false }).limit(15);
    setFailed(Boolean(error));
    if (error) console.error('[notifications] load failed', error.code, error.message);
    else setItems((data ?? []) as StaffNotification[]);
  }, [supabase, userId]);

  useEffect(() => {
    void load();
    let ch: ReturnType<typeof supabase.channel> | null = null;
    let dead = false;
    (async () => {
      await supabase.realtime.setAuth();
      if (dead) return;
      ch = supabase.channel(`notif-${userId}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'staff_notifications', filter: `recipient_id=eq.${userId}` }, (p) => {
          const n = notificationFrom(p);
          if (n) setItems((l) => [n, ...l.filter((x) => x.id !== n.id)].slice(0, 15));
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'staff_notifications', filter: `recipient_id=eq.${userId}` }, (p) => {
          const n = notificationFrom(p);
          if (n) setItems((l) => l.map((x) => (x.id === n.id ? n : x)));
        })
        .subscribe();
    })();
    return () => { dead = true; if (ch) supabase.removeChannel(ch); };
  }, [supabase, userId, load]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc); document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const unread = items.filter((n) => !n.read_at).length;
  const markRead = async (ids: string[]) => {
    if (!ids.length) return;
    const now = new Date().toISOString();
    setItems((l) => l.map((n) => (ids.includes(n.id) ? { ...n, read_at: now } : n)));
    const { error } = await supabase.from('staff_notifications').update({ read_at: now }).in('id', ids).eq('recipient_id', userId);
    if (error) {
      console.error('[notifications] mark read failed', error.code, error.message);
      void load(); // show what the database really holds
    }
  };

  return (
    <div className="relative" ref={wrap}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'} aria-expanded={open} className="relative p-2 text-stone-600 hover:text-ink">
        <Icon name="bell" />
        {unread > 0 && <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-medium text-paper">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] border border-stone-200 bg-paper shadow-xl">
          <div className="flex items-center justify-between border-b border-stone-200 px-4 py-2.5">
            <p className="text-[11px] uppercase tracking-wider2 text-stone-500">Notifications</p>
            {unread > 0 && <button type="button" className="text-xs underline" onClick={() => markRead(items.filter((n) => !n.read_at).map((n) => n.id))}>Mark all read</button>}
          </div>
          <ul className="max-h-96 divide-y divide-stone-100 overflow-y-auto">
            {failed && <li role="alert" className="px-4 py-3 text-center text-sm text-danger">Notifications could not be loaded. <button type="button" className="underline" onClick={() => void load()}>Retry</button></li>}
            {!failed && items.length === 0 && <li className="px-4 py-6 text-center text-sm text-stone-500">No notifications yet.</li>}
            {items.map((n) => (
              <li key={n.id}>
                <Link href={n.conversation_id ? `/admin/chats?c=${n.conversation_id}` : '/admin/chats'} onClick={() => { void markRead([n.id]); setOpen(false); }} className={`block px-4 py-3 hover:bg-stone-50 ${n.read_at ? '' : 'bg-stone-50'}`}>
                  <p className={`text-sm ${n.read_at ? '' : 'font-medium'}`}>{n.title}</p>
                  {n.body && <p className="mt-0.5 truncate text-xs text-stone-500">{n.body}</p>}
                  <p className="mt-1 text-[10px] text-stone-400">{new Date(n.created_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
