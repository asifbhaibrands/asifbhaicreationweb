import 'server-only';
import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { createSupabaseServer } from '@/lib/supabase/server';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { AuthError, getAuth, hasAnyPermission, hasPermission, type AuthContext } from '@/lib/auth/guards';
import { rateLimit, clientIp } from '@/lib/rate-limit';
import { UserError } from '@/lib/actions';
import { aiStatus } from '@/lib/ai/provider';
import { isWithinSupportHours } from './hours';
import type { ChatConversation, ChatMessage, ChatPublicConfig, ChatbotSettings } from './types';
import type { Permission } from '@/lib/auth/permissions';

export const CONV_COLS = 'id,customer_user_id,customer_name,customer_email,status,assigned_to,human_requested_at,resolved_at,last_message_at,last_message_preview,unread_for_staff,unread_for_customer,ai_message_count,created_at';
export const MSG_COLS = 'id,conversation_id,sender_type,sender_id,sender_name,body,metadata,created_at';

export async function getChatSettings(): Promise<ChatbotSettings> {
  const { data, error } = await createSupabaseAdmin().from('chatbot_settings').select('*').eq('id', true).single();
  if (error || !data) throw new UserError('Chat is not set up yet.');
  return data as unknown as ChatbotSettings;
}

export async function businessName(): Promise<string> {
  const { data } = await createSupabaseAdmin().from('business_settings').select('general').eq('id', true).maybeSingle();
  const g = (data?.general ?? {}) as Record<string, string>;
  return g.business_name || g.boutique_name || 'Asif Bhai Creation';
}

export async function publicConfig(): Promise<ChatPublicConfig> {
  const s = await getChatSettings();
  const ai = aiStatus(s);
  return {
    chatbotEnabled: s.chatbot_enabled,
    aiAvailable: s.ai_enabled && s.ai_auto_response && ai.configured,
    liveSupportEnabled: s.live_support_enabled,
    welcomeMessage: s.welcome_message,
    offlineMessage: s.offline_message,
    online: s.live_support_enabled && isWithinSupportHours(s.support_hours, s.support_timezone),
    businessName: await businessName(),
  };
}

export interface CustomerCtx { userId: string; isAnonymous: boolean; email: string | null; ip: string }

/** Verified (JWT-validated) caller for CUSTOMER routes. Anonymous Supabase users are valid. */
export async function requireCustomer(): Promise<CustomerCtx> {
  const { data } = await (await createSupabaseServer()).auth.getUser();
  if (!data.user) throw new AuthError(401, 'Please refresh the page and try again.');
  return { userId: data.user.id, isAnonymous: Boolean((data.user as { is_anonymous?: boolean }).is_anonymous), email: data.user.email ?? null, ip: await clientIp() };
}

export async function loadConversation(id: string): Promise<ChatConversation | null> {
  const { data } = await createSupabaseAdmin().from('conversations').select(CONV_COLS).eq('id', id).maybeSingle();
  return (data as ChatConversation | null) ?? null;
}

export async function ownConversation(id: string, userId: string): Promise<ChatConversation> {
  const c = await loadConversation(id);
  if (!c || c.customer_user_id !== userId) throw new UserError('Conversation not found.');
  return c;
}

export async function insertMessage(conversationId: string, sender: ChatMessage['sender_type'], body: string, extra: { senderId?: string | null; senderName?: string | null; metadata?: Record<string, unknown> } = {}): Promise<ChatMessage> {
  const { data, error } = await createSupabaseAdmin().from('conversation_messages').insert({
    conversation_id: conversationId, sender_type: sender, sender_id: extra.senderId ?? null, sender_name: extra.senderName ?? null,
    body: body.slice(0, 4000), metadata: extra.metadata ?? {},
  }).select(MSG_COLS).single();
  if (error) throw error;
  return data as ChatMessage;
}

export async function addEvent(conversationId: string, type: string, actorType: 'customer' | 'staff' | 'ai' | 'system', actorId: string | null = null, payload: Record<string, unknown> = {}) {
  await createSupabaseAdmin().from('conversation_events').insert({ conversation_id: conversationId, event_type: type, actor_type: actorType, actor_id: actorId, payload });
}

/** Staff access rule, identical to public.can_access_conversation() for staff. */
export function staffCanAccess(ctx: AuthContext, c: Pick<ChatConversation, 'assigned_to'>): boolean {
  if (hasPermission(ctx, 'manage_chats')) return true;
  if (!hasAnyPermission(ctx, ['reply_to_chats', 'assign_conversations', 'resolve_conversations'])) return false;
  return c.assigned_to === null || c.assigned_to === ctx.userId;
}

export async function staffConversation(ctx: AuthContext, id: string): Promise<ChatConversation> {
  const c = await loadConversation(id);
  if (!c || !staffCanAccess(ctx, c)) throw new UserError('Conversation not found.');
  return c;
}

/** Active staff (and owners) holding any of the given permissions. Owners always included. */
export async function staffWith(perms: Permission[]): Promise<{ id: string; name: string }[]> {
  const db = createSupabaseAdmin();
  const { data: roles } = await db.from('user_roles').select('user_id, role').eq('is_active', true).in('role', ['owner', 'staff']);
  const ids = (roles ?? []).map((r) => r.user_id as string);
  if (!ids.length) return [];
  const { data: profiles } = await db.from('profiles').select('id, full_name, email').in('id', ids);
  const nameOf = new Map((profiles ?? []).map((p) => [p.id as string, (p.full_name || p.email || 'Staff') as string]));
  const out: { id: string; name: string }[] = [];
  for (const r of roles ?? []) {
    const id = r.user_id as string;
    if (r.role === 'owner') { out.push({ id, name: nameOf.get(id) ?? 'Owner' }); continue; }
    const { data } = await db.rpc('effective_permissions', { p_user: id });
    if (((data as string[] | null) ?? []).some((p) => (perms as string[]).includes(p))) out.push({ id, name: nameOf.get(id) ?? 'Staff' });
  }
  return out;
}

export async function notify(recipients: string[], n: { type: 'new_conversation' | 'customer_message' | 'human_requested' | 'assigned' | 'staff_reply'; conversationId: string; title: string; body?: string; exclude?: string }) {
  const ids = [...new Set(recipients)].filter((i) => i !== n.exclude);
  if (!ids.length) return;
  const { error } = await createSupabaseAdmin().from('staff_notifications').insert(
    ids.map((recipient_id) => ({ recipient_id, type: n.type, conversation_id: n.conversationId, title: n.title.slice(0, 160), body: n.body ? n.body.slice(0, 200) : null })),
  );
  if (error) console.error('[chat] notify failed', error.message);
}

/** Who should hear about customer activity: the assignee if any, otherwise every agent who can reply. */
export async function activityRecipients(c: Pick<ChatConversation, 'assigned_to'>): Promise<string[]> {
  if (c.assigned_to) return [c.assigned_to];
  return (await staffWith(['reply_to_chats', 'manage_chats'])).map((s) => s.id);
}

/** customer_message notifications are throttled: skip when the recipient already has an unread one for this conversation. */
export async function notifyCustomerMessage(c: ChatConversation, preview: string) {
  const recipients = await activityRecipients(c);
  if (!recipients.length) return;
  const { data } = await createSupabaseAdmin().from('staff_notifications').select('recipient_id')
    .eq('conversation_id', c.id).eq('type', 'customer_message').is('read_at', null).in('recipient_id', recipients);
  const already = new Set((data ?? []).map((r) => r.recipient_id as string));
  await notify(recipients.filter((r) => !already.has(r)), { type: 'customer_message', conversationId: c.id, title: `New message from ${c.customer_name || 'a customer'}`, body: preview });
}

export async function limit(key: string, max: number, windowSeconds: number, message = 'You are sending messages too quickly. Please wait a moment and try again.') {
  if (!(await rateLimit(key, max, windowSeconds))) throw new TooManyRequests(message);
}
export class TooManyRequests extends Error {}

export const ok = (data: unknown, init?: number) => NextResponse.json(data, { status: init ?? 200, headers: { 'cache-control': 'no-store' } });

/** Wrap a route handler: maps auth / validation / user errors to safe JSON. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AuthError) return ok({ error: e.message }, e.status);
    if (e instanceof TooManyRequests) return ok({ error: e.message }, 429);
    if (e instanceof UserError) return ok({ error: e.message }, 400);
    if (e instanceof ZodError) return ok({ error: e.issues[0]?.message ?? 'Invalid request.' }, 400);
    if (e instanceof SyntaxError) return ok({ error: 'Invalid request.' }, 400);
    console.error('[chat route]', e);
    return ok({ error: 'Something went wrong. Please try again.' }, 500);
  }
}

export async function withStaff(anyOf: Permission[], fn: (ctx: AuthContext) => Promise<Response>): Promise<Response> {
  return handle(async () => {
    const ctx = await getAuth();
    if (!ctx) throw new AuthError(401);
    if (ctx.role === 'customer') throw new AuthError(403);
    if (!hasAnyPermission(ctx, anyOf)) throw new AuthError(403);
    return fn(ctx);
  });
}

export async function endAssignments(conversationId: string) {
  await createSupabaseAdmin().from('conversation_assignments').update({ ended_at: new Date().toISOString() }).eq('conversation_id', conversationId).is('ended_at', null);
}
export const displayName = (ctx: AuthContext) => ctx.fullName || ctx.staffRoleName || 'Support';
