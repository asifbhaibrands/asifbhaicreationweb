import { z } from 'zod';

export const cartLineSchema = z.object({
  variantId: z.string().uuid(),
  quantity: z.coerce.number().int().min(1).max(20),
});
export const cartItemsSchema = z.array(cartLineSchema).max(50);
export type CartLineInput = z.infer<typeof cartLineSchema>;

export const quoteRequestSchema = z.object({
  items: cartItemsSchema,
  coupon: z.string().trim().max(40).optional().nullable(),
});

export const wishlistIdsSchema = z.array(z.string().uuid()).max(200);
