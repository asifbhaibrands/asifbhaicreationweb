import 'server-only';
import type { PaymentProvider } from '../types';

/**
 * Registry of payment gateway adapters.
 *
 * NO gateway is bundled on purpose: the client has not selected one yet and we do not fake payments.
 * To add one (e.g. Safepay, PayFast, Stripe, 2Checkout...), copy `_template.ts`, implement the three methods using the
 * gateway's official API, then register it below and set PAYMENT_PROVIDER=<key> plus its credentials in the environment.
 * See DEPLOYMENT.md > "Adding a payment gateway".
 */
export const providers: Record<string, PaymentProvider> = {
  // example: safepay: safepayProvider,
};
