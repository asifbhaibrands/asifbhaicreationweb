import { z } from 'zod';

const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(200);
const phone = z.string().trim().regex(/^[+\d][\d\s\-()]{6,19}$/, 'Enter a valid phone number');
const password = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(100)
  .regex(/[A-Za-z]/, 'Include at least one letter')
  .regex(/\d/, 'Include at least one number');

export const loginSchema = z.object({ email, password: z.string().min(1, 'Enter your password').max(200) });

export const registerSchema = z
  .object({
    full_name: z.string().trim().min(2, 'Enter your full name').max(100),
    email,
    phone: phone.optional().or(z.literal('').transform(() => undefined)),
    password,
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { path: ['confirm'], message: 'Passwords do not match' });

export const forgotSchema = z.object({ email });

export const resetSchema = z
  .object({ password, confirm: z.string() })
  .refine((d) => d.password === d.confirm, { path: ['confirm'], message: 'Passwords do not match' });

export const profileSchema = z.object({
  full_name: z.string().trim().min(2, 'Enter your full name').max(100),
  phone: phone.optional().or(z.literal('').transform(() => undefined)),
});

export const addressSchema = z.object({
  id: z.string().uuid().optional(),
  label: z.string().trim().max(40).optional(),
  full_name: z.string().trim().min(2, 'Enter a name').max(100),
  phone,
  address_line: z.string().trim().min(5, 'Enter the full address').max(300),
  city: z.string().trim().min(2, 'Enter a city').max(80),
  province: z.string().trim().min(2, 'Enter a province').max(80),
  postal_code: z.string().trim().max(12).optional(),
  country: z.string().trim().min(2).max(60).default('Pakistan'),
  is_default: z.boolean().default(false),
});
