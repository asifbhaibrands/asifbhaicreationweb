import 'server-only';
import { headers } from 'next/headers';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import type { AuthContext } from '@/lib/auth/guards';

/** Staff activity log. Never throws: a logging failure must not break the action being logged. */
export async function audit(
  ctx: Pick<AuthContext, 'userId' | 'email' | 'role'>,
  action: string,
  entityType?: string,
  entityId?: string | null,
  metadata: Record<string, unknown> = {},
) {
  try {
    const h = await headers();
    const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? h.get('x-real-ip') ?? null;
    await createSupabaseAdmin().from('audit_logs').insert({
      actor_id: ctx.userId,
      actor_email: ctx.email,
      actor_role: ctx.role,
      action,
      entity_type: entityType ?? null,
      entity_id: entityId ?? null,
      metadata,
      ip,
    });
  } catch (e) {
    console.error('[audit] failed', e);
  }
}
