import { z } from 'zod';
import { ENQUIRY_SERVICE_OPTIONS } from '../config/library';

/**
 * Normalizes an Indian mobile number by removing spaces, hyphens, and +91/0 prefixes
 * and validates that it is a 10-digit Indian mobile number starting with 6, 7, 8, or 9.
 */
export function normalizeIndianMobile(raw: string): string {
  const cleaned = raw.replace(/[\s\-()]/g, '');
  if (cleaned.startsWith('+91')) {
    return cleaned.slice(3);
  }
  if (cleaned.startsWith('91') && cleaned.length === 12) {
    return cleaned.slice(2);
  }
  if (cleaned.startsWith('0') && cleaned.length === 11) {
    return cleaned.slice(1);
  }
  return cleaned;
}

export const enquirySchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Please enter your full name (at least 2 characters).')
    .max(100, 'Full name must not exceed 100 characters.'),
  email: z
    .string()
    .trim()
    .min(1, 'Please enter your email address.')
    .email('Please enter a valid email address.')
    .max(150, 'Email address is too long.'),
  mobile: z
    .string()
    .trim()
    .min(1, 'Please enter your mobile number.')
    .refine(
      (val) => /^[6-9]\d{9}$/.test(normalizeIndianMobile(val)),
      'Please enter a valid 10-digit Indian mobile number (e.g., +91 9876543210 or 9876543210).',
    ),
  service: z
    .string()
    .min(1, 'Please select a service or study hall.')
    .refine(
      (val) => (ENQUIRY_SERVICE_OPTIONS as readonly string[]).includes(val),
      'Please select a valid service option.',
    ),
  otherService: z
    .string()
    .trim()
    .max(150, 'Please keep the requirement under 150 characters.')
    .optional()
    .or(z.literal('')),
  message: z
    .string()
    .trim()
    .max(1000, 'Message must not exceed 1000 characters.')
    .optional()
    .or(z.literal('')),
  website: z.string().max(0).optional().or(z.literal('')),
});

export type EnquirySchemaInput = z.infer<typeof enquirySchema>;
