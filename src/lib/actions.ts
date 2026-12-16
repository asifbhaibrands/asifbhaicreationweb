import 'server-only';
import { ZodError } from 'zod';
import { AuthError } from '@/lib/auth/guards';

export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

/** Wraps a server action body: converts auth/validation/database errors into a safe ActionResult (no stack traces to the client). */
export async function runAction<T>(fn: () => Promise<T>, okMessage?: string): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data, message: okMessage };
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: e.message };
    if (e instanceof ZodError) {
      return { ok: false, error: 'Please check the highlighted fields.', fieldErrors: e.flatten().fieldErrors as Record<string, string[]> };
    }
    if (e instanceof UserError) return { ok: false, error: e.message };
    const msg = (e as { message?: string })?.message ?? '';
    const mapped = mapDbError(msg);
    if (mapped) return { ok: false, error: mapped };
    // Next.js control-flow errors (redirect/notFound) must pass through
    if (typeof (e as { digest?: string })?.digest === 'string' && /^NEXT_/.test((e as { digest: string }).digest)) throw e;
    console.error('[action error]', e);
    return { ok: false, error: 'Something went wrong. Please try again.' };
  }
}

/** Errors whose message is safe to show to the user. */
export class UserError extends Error {}

const DB_MESSAGES: Record<string, string> = {
  STORE_UNAVAILABLE: 'The store is temporarily unavailable. Please try again later.',
  PAYMENT_METHOD_DISABLED: 'That payment method is not available right now.',
  PAYMENT_METHOD_INVALID: 'Please choose a valid payment method.',
  EMAIL_INVALID: 'Please enter a valid email address.',
  CART_INVALID: 'Your bag is empty or invalid.',
  QUANTITY_INVALID: 'Please choose a valid quantity.',
  CUSTOMER_BLOCKED: 'We are unable to process orders for this account. Please contact us.',
  COUPON_REQUIRED: 'Enter a coupon code.',
  COUPON_INVALID: 'That coupon code is not valid.',
  COUPON_NOT_STARTED: 'That coupon is not active yet.',
  COUPON_EXPIRED: 'That coupon has expired.',
  COUPON_EXHAUSTED: 'That coupon has reached its usage limit.',
  COUPON_MIN_ORDER: 'Your order does not meet the minimum amount for that coupon.',
  COUPON_ALREADY_USED: 'You have already used that coupon.',
  ORDER_NOT_FOUND: 'Order not found.',
  ORDER_ALREADY_CANCELLED: 'This order is already cancelled.',
  ORDER_NOT_CANCELLABLE: 'This order can no longer be cancelled because it has shipped.',
  REFUND_REQUIRES_PAID: 'Only paid orders can be refunded.',
  PAYMENT_STATUS_INVALID: 'Invalid payment status.',
  AMOUNT_MISMATCH: 'Payment amount does not match the order total.',
};

export function mapDbError(message: string): string | null {
  const code = message.split(':')[0]?.trim();
  if (code && DB_MESSAGES[code]) return DB_MESSAGES[code];
  if (message.startsWith('OUT_OF_STOCK')) return 'Sorry, one of the items is no longer available in the quantity you selected.';
  if (message.startsWith('VARIANT_UNAVAILABLE')) return 'One of the items in your bag is no longer available.';
  if (message.startsWith('STATUS_TRANSITION_INVALID')) return 'That status change is not allowed from the current status.';
  if (/duplicate key value/.test(message)) return 'That value is already in use. Please choose another.';
  if (/violates foreign key/.test(message)) return 'This record is still used elsewhere and cannot be removed.';
  if (/violates check constraint/.test(message)) return 'One of the values is not allowed. Please review the form.';
  return null;
}

/** The variant id inside OUT_OF_STOCK:<uuid> / VARIANT_UNAVAILABLE:<uuid> errors, if any. */
export function variantFromDbError(message: string): string | null {
  const m = message.match(/^(?:OUT_OF_STOCK|VARIANT_UNAVAILABLE):([0-9a-f-]{36})/);
  return m ? m[1] : null;
}
