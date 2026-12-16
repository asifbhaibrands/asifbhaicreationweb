import { z } from 'zod';
export const reviewSchema = z.object({
  product_id: z.string().uuid(),
  rating: z.coerce.number().int().min(1, 'Choose a rating').max(5),
  title: z.string().trim().max(120).optional().or(z.literal('').transform(() => undefined)),
  body: z.string().trim().min(5, 'Tell us a little more').max(2000),
});
