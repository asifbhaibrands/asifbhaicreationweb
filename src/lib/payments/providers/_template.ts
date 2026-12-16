import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { PaymentProvider } from '../types';

/**
 * TEMPLATE - not registered, not functional. Copy and adapt to your chosen gateway's documentation.
 * Everything gateway-specific is marked TODO.
 */
export const templateProvider: PaymentProvider = {
  key: 'template',
  displayName: 'Template Gateway',

  isConfigured: () => Boolean(process.env.TEMPLATE_API_KEY && process.env.TEMPLATE_WEBHOOK_SECRET),

  async createCheckout(order) {
    // TODO: call the gateway API server-side to create a hosted checkout session for `order.amount` / `order.currency`.
    //       Put order.id in the gateway's metadata/reference so the webhook can find the order.
    //       Use success/cancel URLs like `${siteUrl()}/order/${order.orderNumber}?paid=pending`.
    throw new Error(`Not implemented for order ${order.orderNumber}`);
  },

  async verifyWebhook(rawBody, headers) {
    // TODO: use the exact signing scheme from the gateway docs. Typical HMAC-SHA256 example:
    const signature = headers.get('x-signature') ?? '';
    const expected = createHmac('sha256', process.env.TEMPLATE_WEBHOOK_SECRET ?? '').update(rawBody).digest('hex');
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const body = JSON.parse(rawBody);
    return {
      orderId: String(body.metadata?.order_id),
      providerRef: String(body.id),
      status: body.status === 'succeeded' ? 'paid' : 'failed',
      amount: Number(body.amount),
      raw: body,
    };
  },
};
