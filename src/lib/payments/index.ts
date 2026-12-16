import 'server-only';
import type { PaymentProvider } from './types';
import { providers } from './providers';

export type { PaymentProvider } from './types';

/** The active gateway is chosen with PAYMENT_PROVIDER=<key>. Returns null when none is selected/configured. */
export function getActiveProvider(): PaymentProvider | null {
  const key = process.env.PAYMENT_PROVIDER;
  if (!key) return null;
  const p = providers[key];
  return p && p.isConfigured() ? p : null;
}

export function getProviderByKey(key: string): PaymentProvider | null {
  const p = providers[key];
  return p && p.isConfigured() ? p : null;
}

/** Whether online payment can really be offered at checkout (a configured provider exists). */
export function onlinePaymentsAvailable(): boolean {
  return getActiveProvider() !== null;
}
