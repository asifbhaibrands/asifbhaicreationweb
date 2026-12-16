import { NextResponse } from 'next/server';
import { getProviderByKey } from '@/lib/payments';
import { createSupabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Payment gateway webhook receiver.
 *  1. the adapter verifies the signature against the RAW body (unverified requests are rejected)
 *  2. the database function apply_payment_result() updates the order idempotently
 *     (paid -> confirmed; failed -> order cancelled + stock restored)
 */
export async function POST(req: Request, ctx: { params: Promise<{ provider: string }> }) {
  const { provider: key } = await ctx.params;
  const provider = getProviderByKey(key);
  if (!provider) return NextResponse.json({ error: 'Unknown provider' }, { status: 404 });

  const raw = await req.text();
  let event;
  try {
    event = await provider.verifyWebhook(raw, req.headers);
  } catch (e) {
    console.error('[webhook] verification error', key, e);
    event = null;
  }
  if (!event) return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });

  const { error } = await createSupabaseAdmin().rpc('apply_payment_result', {
    p_order: event.orderId,
    p_provider: provider.key,
    p_provider_ref: event.providerRef,
    p_status: event.status,
    p_amount: event.amount ?? null,
    p_raw: event.raw,
  });
  if (error) {
    console.error('[webhook] apply_payment_result failed', error.message);
    // 4xx for business-rule problems (do not retry), 5xx otherwise so the gateway retries
    const permanent = /ORDER_NOT_FOUND|ORDER_NOT_ONLINE|AMOUNT_MISMATCH|PAYMENT_STATUS_INVALID/.test(error.message);
    return NextResponse.json({ error: 'Could not apply payment' }, { status: permanent ? 422 : 500 });
  }
  return NextResponse.json({ received: true });
}
