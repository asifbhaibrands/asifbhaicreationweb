import { buildMetadata } from '@/lib/seo';
import { getSettings } from '@/lib/settings';
import { onlinePaymentsAvailable } from '@/lib/payments';
import { getCheckoutPrefill } from '../_actions/checkout';
import { CheckoutClient } from './checkout-client';

export const dynamic = 'force-dynamic';
export const generateMetadata = () => buildMetadata({ title: 'Checkout', path: '/checkout', noindex: true });

export default async function CheckoutPage() {
  const [s, prefill] = await Promise.all([getSettings(), getCheckoutPrefill()]);
  const methods = {
    cod: s.store.cod_enabled,
    online: s.store.online_payment_enabled && onlinePaymentsAvailable(),
    onlineLabel: s.store.online_payment_label || 'Pay online',
  };
  return <CheckoutClient prefill={prefill} methods={methods} country={s.address.country || 'Pakistan'} unavailable={!s.store.store_available} />;
}
