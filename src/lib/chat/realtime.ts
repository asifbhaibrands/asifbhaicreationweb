import type { ChatConversation, ChatMessage, StaffNotification } from './types';

/**
 * Realtime payloads are untrusted shapes. When the subscriber may not read the table, Supabase still sends the
 * event, with `errors` set and an empty record. Such a record must never reach component state.
 */
export interface ChangePayload { errors?: string[] | null; new?: unknown }

function record(p: ChangePayload): Record<string, unknown> | null {
  if (p.errors?.length) {
    console.error('[realtime] change event rejected:', p.errors.join(', '));
    return null;
  }
  const row = p.new as Record<string, unknown> | null | undefined;
  return row && typeof row.id === 'string' ? row : null;
}

const has = (row: Record<string, unknown>, keys: string[]) => keys.every((k) => typeof row[k] === 'string');

export function notificationFrom(p: ChangePayload): StaffNotification | null {
  const row = record(p);
  return row && has(row, ['recipient_id', 'title', 'created_at']) ? (row as unknown as StaffNotification) : null;
}

export function messageFrom(p: ChangePayload): ChatMessage | null {
  const row = record(p);
  return row && has(row, ['conversation_id', 'sender_type', 'body', 'created_at']) ? (row as unknown as ChatMessage) : null;
}

/** Adds or updates one conversation, newest first. Returns the same list if the event is unusable. */
export function mergeConversation(list: ChatConversation[], p: ChangePayload): ChatConversation[] {
  const row = record(p);
  if (!row) return list;
  const next = { ...list.find((c) => c.id === row.id), ...row } as Record<string, unknown>;
  if (!has(next, ['status', 'last_message_at'])) return list;
  return [next as unknown as ChatConversation, ...list.filter((c) => c.id !== row.id)]
    .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at));
}
