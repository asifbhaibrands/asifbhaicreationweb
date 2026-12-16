import 'server-only';
import { notFound } from 'next/navigation';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import type { Order, OrderItem } from '@/lib/types';

const UUID = /^[0-9a-f-]{36}$/i;

export interface OrderBundle {
  order: Order;
  items: OrderItem[];
  events: { id: string; event_type: string; from_value: string | null; to_value: string | null; note: string | null; actor_id: string | null; created_at: string }[];
  notes: { id: string; body: string; author_id: string | null; created_at: string }[];
  payments: { id: string; provider: string; provider_ref: string | null; amount: number; status: string; created_at: string }[];
  actors: Record<string, string>;
}

export async function loadOrder(id: string): Promise<OrderBundle> {
  if (!UUID.test(id)) notFound();
  const db = createSupabaseAdmin();
  const { data: order } = await db.from('orders').select('*').eq('id', id).maybeSingle();
  if (!order) notFound();
  const [items, events, notes, payments] = await Promise.all([
    db.from('order_items').select('*').eq('order_id', id).order('product_name'),
    db.from('order_events').select('*').eq('order_id', id).order('created_at', { ascending: true }),
    db.from('order_notes').select('*').eq('order_id', id).order('created_at', { ascending: false }),
    db.from('payments').select('id, provider, provider_ref, amount, status, created_at').eq('order_id', id).order('created_at', { ascending: false }),
  ]);
  const ids = [...new Set([...(events.data ?? []).map((e) => e.actor_id), ...(notes.data ?? []).map((n) => n.author_id)].filter(Boolean))] as string[];
  const actors: Record<string, string> = {};
  if (ids.length) {
    const { data: profs } = await db.from('profiles').select('id, full_name, email').in('id', ids);
    (profs ?? []).forEach((p) => { actors[p.id] = p.full_name || p.email || 'Staff'; });
  }
  return { order: order as Order, items: (items.data ?? []) as OrderItem[], events: events.data ?? [], notes: notes.data ?? [], payments: payments.data ?? [], actors };
}
