import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Signed capability token that lets a guest re-open THEIR order confirmation page (/order/ABC-1001?t=...).
 * Derived from order number + email with a server secret; reveals nothing and cannot be guessed.
 */
const secret = () => process.env.SUPABASE_SERVICE_ROLE_KEY ?? 'dev-only-secret';

export function makeOrderToken(orderNumber: string, email: string) {
  return createHmac('sha256', secret()).update(`${orderNumber}|${email.toLowerCase()}`).digest('hex').slice(0, 32);
}
export function verifyOrderToken(orderNumber: string, email: string, token: string | undefined | null) {
  if (!token) return false;
  const a = Buffer.from(makeOrderToken(orderNumber, email));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}
