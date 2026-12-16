import { z } from 'zod';
import { cartItemsSchema } from './cart';

export const checkoutSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(100),
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(200),
  phone: z.string().trim().regex(/^[+\d][\d\s\-()]{6,19}$/, 'Enter a valid phone number'),
  address: z.string().trim().min(5, 'Enter your full address').max(300),
  city: z.string().trim().min(2, 'Enter your city').max(80),
  province: z.string().trim().min(2, 'Enter your province').max(80),
  postal_code: z.string().trim().max(12).optional().or(z.literal('').transform(() => undefined)),
  note: z.string().trim().max(500).optional().or(z.literal('').transform(() => undefined)),
  payment_method: z.enum(['cod', 'online']),
  coupon: z.string().trim().max(40).optional().or(z.literal('').transform(() => undefined)),
  items: cartItemsSchema.min(1, 'Your bag is empty'),
});
export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const trackSchema = z.object({
  order_number: z.string().trim().toUpperCase().regex(/^ABC-\d{3,10}$/, 'Enter your order number, e.g. ABC-1001'),
  email: z.string().trim().toLowerCase().email('Enter the email used for the order'),
});
