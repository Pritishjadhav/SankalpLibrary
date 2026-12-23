import { z } from 'zod';

export function getPasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Too weak' | 'Weak' | 'Fair' | 'Good' | 'Strong';
} {
  let checks = 0;
  if (password.length >= 8) checks += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) checks += 1;
  if (/\d/.test(password)) checks += 1;
  if (/[^A-Za-z0-9]/.test(password)) checks += 1;

  if (password.length === 0) return { score: 0, label: 'Too weak' };
  if (checks <= 1) return { score: 1, label: 'Weak' };
  if (checks === 2) return { score: 2, label: 'Fair' };
  if (checks === 3) return { score: 3, label: 'Good' };
  return { score: 4, label: 'Strong' };
}

export const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(128, 'Password must not exceed 128 characters.')
  .refine(
    (val) => /[a-z]/.test(val) && /[A-Z]/.test(val) && /\d/.test(val),
    'Password must include uppercase, lowercase, and at least one number.',
  );

export const studentSignUpSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Please enter your full name (at least 2 characters).')
      .max(100, 'Full name must not exceed 100 characters.'),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .min(1, 'Please enter your email address.')
      .email('Please enter a valid email address.')
      .max(150, 'Email address is too long.'),
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, 'Please enter your email address.')
    .email('Please enter a valid email address.'),
  password: z.string().min(1, 'Please enter your password.'),
  rememberMe: z.boolean().optional().default(false),
});

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, 'Please enter your registered email address.')
    .email('Please enter a valid email address.'),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().min(10, 'Invalid or missing reset token.'),
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });
