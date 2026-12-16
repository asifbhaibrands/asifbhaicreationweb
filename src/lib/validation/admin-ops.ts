import { z } from 'zod';
import { ORDER_STATUSES, PAYMENT_STATUSES } from '@/lib/types';

const uuid = z.string().uuid();
const optText = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));

export const orderStatusInput = z.object({ orderId: uuid, status: z.enum(ORDER_STATUSES as [string, ...string[]]), note: optText(500) });
export const paymentStatusInput = z.object({ orderId: uuid, status: z.enum(PAYMENT_STATUSES as [string, ...string[]]), note: optText(500) });
export const cancelOrderInput = z.object({ orderId: uuid, reason: z.string().trim().min(3, 'Please give a reason').max(500) });
export const refundOrderInput = z.object({ orderId: uuid, note: optText(500) });
export const trackingInput = z.object({
  orderId: uuid,
  courier: optText(80),
  trackingNumber: optText(120),
  trackingUrl: z.string().trim().max(500).optional().transform((v) => v || null)
    .refine((v) => !v || /^https?:\/\//i.test(v), 'Tracking link must start with http:// or https://'),
});
export const orderNoteInput = z.object({ orderId: uuid, body: z.string().trim().min(1, 'Write a note').max(4000) });

export const customerStatusInput = z.object({ customerId: uuid, status: z.enum(['active', 'blocked']) });
export const customerNotesInput = z.object({ customerId: uuid, notes: z.string().trim().max(4000).transform((v) => v || null) });

export const STOCK_REASONS = ['restock', 'correction', 'damage', 'return', 'manual'] as const;
export const stockAdjustInput = z.object({
  variantId: uuid,
  mode: z.enum(['delta', 'set']),
  value: z.coerce.number().int('Whole numbers only').min(-100000).max(100000),
  reason: z.enum(STOCK_REASONS),
  note: optText(300),
});
export const thresholdInput = z.object({ variantId: uuid, threshold: z.coerce.number().int().min(0).max(10000) });

const num = (label: string) => z.coerce.number({ invalid_type_error: `${label} must be a number` });
const optNum = z.preprocess((v) => (v === '' || v === null || v === undefined ? null : v), z.coerce.number().nullable());
const optInt = z.preprocess((v) => (v === '' || v === null || v === undefined ? null : v), z.coerce.number().int().positive().nullable());
const optDate = z.preprocess((v) => (v === '' || v === null || v === undefined ? null : v), z.string().datetime({ offset: true }).nullable());

export const couponInput = z.object({
  id: uuid.optional(),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,32}$/, 'Use 3-32 letters, numbers, - or _'),
  description: optText(200),
  discount_type: z.enum(['percentage', 'fixed']),
  discount_value: num('Discount').positive('Must be greater than 0'),
  max_discount_amount: optNum.refine((v) => v === null || v > 0, 'Must be greater than 0'),
  min_order_amount: num('Minimum order').min(0).default(0),
  usage_limit: optInt,
  per_customer_limit: z.coerce.number().int().min(1).default(1),
  starts_at: optDate,
  expires_at: optDate,
  is_active: z.boolean().default(true),
}).superRefine((v, ctx) => {
  if (v.discount_type === 'percentage' && v.discount_value > 100) ctx.addIssue({ code: 'custom', path: ['discount_value'], message: 'Percentage cannot exceed 100' });
  if (v.starts_at && v.expires_at && new Date(v.expires_at) <= new Date(v.starts_at)) ctx.addIssue({ code: 'custom', path: ['expires_at'], message: 'Expiry must be after the start date' });
});
export const couponToggleInput = z.object({ id: uuid, is_active: z.boolean() });

export const reviewStatusInput = z.object({ id: uuid, status: z.enum(['approved', 'rejected', 'pending']) });
