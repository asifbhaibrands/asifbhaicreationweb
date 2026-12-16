'use server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { requireOwner } from '@/lib/auth/guards';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { audit } from '@/lib/audit';
import { runAction, UserError, type ActionResult } from '@/lib/actions';
import { SETTINGS_SCHEMAS, SETTINGS_SECTIONS, type SettingsSection } from '@/lib/validation/admin-catalog';
import { onlinePaymentsAvailable } from '@/lib/payments';
import { destroyOrphans } from '@/lib/cloudinary';

/** OWNER only. Each tab validates against its own schema and merges into its own jsonb column. */
export async function saveSettingsAction(section: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireOwner();
    if (!(SETTINGS_SECTIONS as string[]).includes(section)) throw new UserError('Unknown settings section.');
    const sec = section as SettingsSection;
    const parsed = SETTINGS_SCHEMAS[sec].parse(input) as Record<string, unknown>;
    if (sec === 'store' && parsed.online_payment_enabled && !onlinePaymentsAvailable()) {
      throw new UserError('Online payment cannot be switched on until a payment provider is configured on the server.');
    }
    if (sec === 'store' && !parsed.cod_enabled && !parsed.online_payment_enabled) {
      throw new UserError('Enable at least one payment method, otherwise customers cannot check out.');
    }
    const db = createSupabaseAdmin();
    const { data: row, error: readErr } = await db.from('business_settings').select(sec).eq('id', true).maybeSingle();
    if (readErr) throw readErr;
    if (!row) throw new UserError('Business settings row is missing. Run the database migrations.');
    const current = ((row as unknown as Record<string, Record<string, unknown>>)[sec]) ?? {};
    const merged = { ...current, ...parsed };
    const { error } = await db.from('business_settings').update({ [sec]: merged, updated_by: ctx.userId }).eq('id', true);
    if (error) throw error;
    if (sec === 'branding') {
      const ids = (o: Record<string, unknown>) => [o.logo_public_id, o.footer_logo_public_id, o.favicon_public_id] as string[];
      await destroyOrphans(ids(current), ids(merged));
    }
    await audit(ctx, 'settings.update', 'business_settings', sec, { fields: Object.keys(parsed) });
    revalidateTag('settings');
    revalidatePath('/admin/settings');
    return undefined;
  }, 'Settings saved');
}
