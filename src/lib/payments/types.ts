export interface PaymentOrder {
  id: string;
  orderNumber: string;
  amount: number;
  currency: string;
  email: string;
  phone: string;
  name: string;
}

export interface CheckoutSession {
  /** Where to send the customer to pay */
  redirectUrl: string;
  /** Gateway's id for this payment/session; stored in payments.provider_ref */
  providerRef?: string;
}

/** A webhook that has been cryptographically VERIFIED by the provider adapter. */
export interface VerifiedPaymentEvent {
  orderId: string;
  providerRef: string;
  status: 'paid' | 'failed';
  amount?: number;
  raw: Record<string, unknown>;
}

export interface PaymentProvider {
  /** url-safe key; webhook endpoint is /api/payments/webhook/<key> */
  key: string;
  displayName: string;
  /** true only when every required env var is present */
  isConfigured(): boolean;
  createCheckout(order: PaymentOrder): Promise<CheckoutSession>;
  /**
   * Verify authenticity (HMAC signature / gateway API callback) of a webhook using the RAW body.
   * MUST return null (or throw) when verification fails. Never trust an unsigned payload.
   */
  verifyWebhook(rawBody: string, headers: Headers): Promise<VerifiedPaymentEvent | null>;
}
