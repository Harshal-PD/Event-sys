import { z } from 'zod';

const MIN_PASSWORD_LENGTH = 8;

export const loginFormSchema = z.object({
  email: z.string().trim().pipe(z.email('Please enter a valid email address')),
  password: z.string().min(1, 'Password is required'),
});

export type LoginFormValues = z.infer<typeof loginFormSchema>;

export const registerFormSchema = z.object({
  name: z.string().trim().min(1, 'Full name is required').max(120, 'Name is too long'),
  email: z.string().trim().pipe(z.email('Please enter a valid email address')),
  password: z
    .string()
    .min(MIN_PASSWORD_LENGTH, `Password must be at least ${MIN_PASSWORD_LENGTH} characters`),
});

export type RegisterFormValues = z.infer<typeof registerFormSchema>;
