import { z } from 'zod';

const AUTH_CONSTRAINTS = {
  MAX_NAME_LENGTH: 120,
  MAX_EMAIL_LENGTH: 255,
  MIN_PASSWORD_LENGTH: 8,
  MAX_PASSWORD_LENGTH: 128,
} as const;

// Note: z.object strips unknown keys (such as a client-supplied `role`) by default,
// preventing mass-assignment privilege escalation at the HTTP boundary.
export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'is required')
    .max(
      AUTH_CONSTRAINTS.MAX_NAME_LENGTH,
      `must be at most ${AUTH_CONSTRAINTS.MAX_NAME_LENGTH} characters`,
    ),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(AUTH_CONSTRAINTS.MAX_EMAIL_LENGTH)
    .pipe(z.email('must be a valid email address')),
  password: z
    .string()
    .min(
      AUTH_CONSTRAINTS.MIN_PASSWORD_LENGTH,
      `must be at least ${AUTH_CONSTRAINTS.MIN_PASSWORD_LENGTH} characters`,
    )
    .max(AUTH_CONSTRAINTS.MAX_PASSWORD_LENGTH),
});

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(AUTH_CONSTRAINTS.MAX_EMAIL_LENGTH)
    .pipe(z.email('must be a valid email address')),
  password: z.string().min(1, 'is required'),
});
