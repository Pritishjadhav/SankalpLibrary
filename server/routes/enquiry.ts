import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  enquirySchema,
  normalizeIndianMobile,
} from '../../src/schemas/enquirySchema';
import { sendEnquiryEmail } from '../services/emailService';
import { stripControlChars } from '../utils/sanitize';

export const enquiryRouter = Router();

const enquiryRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 6,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    message:
      'Too many enquiry requests from this connection. Please wait a few minutes or call +91 7755999944.',
  },
});

const recentSubmissions = new Map<string, number>();
const DEDUPE_WINDOW_MS = 60 * 1000;

function isDuplicateSubmission(key: string): boolean {
  const now = Date.now();
  for (const [entryKey, timestamp] of recentSubmissions.entries()) {
    if (now - timestamp > DEDUPE_WINDOW_MS) {
      recentSubmissions.delete(entryKey);
    }
  }
  const lastSubmitted = recentSubmissions.get(key);
  if (lastSubmitted && now - lastSubmitted <= DEDUPE_WINDOW_MS) {
    return true;
  }
  recentSubmissions.set(key, now);
  return false;
}

enquiryRouter.post('/', enquiryRateLimiter, async (req, res) => {
  const parsed = enquirySchema.safeParse(req.body);
  if (!parsed.success) {
    const flattened = parsed.error.flatten();
    return res.status(400).json({
      success: false,
      message: 'Please check the highlighted enquiry fields and try again.',
      errors: flattened.fieldErrors,
    });
  }

  const data = parsed.data;

  // Honeypot spam protection
  if (data.website && data.website.trim().length > 0) {
    return res.status(400).json({
      success: false,
      message: 'Invalid submission detected.',
    });
  }

  const normalizedMobile = `+91 ${normalizeIndianMobile(data.mobile)}`;
  const dedupeKey = `${data.email.toLowerCase()}|${normalizedMobile}|${data.service}`;
  if (isDuplicateSubmission(dedupeKey)) {
    return res.status(429).json({
      success: false,
      message:
        'Your enquiry was just received. Please wait a minute before submitting again.',
    });
  }

  try {
    await sendEnquiryEmail({
      fullName: stripControlChars(data.fullName),
      email: stripControlChars(data.email),
      mobile: normalizedMobile,
      service: data.service,
      otherService: data.otherService
        ? stripControlChars(data.otherService)
        : undefined,
      message: data.message ? stripControlChars(data.message) : undefined,
    });

    return res.status(200).json({
      success: true,
      message:
        'Thank you for your enquiry. Our team at Sankalp Library will contact you shortly.',
    });
  } catch (error) {
    console.error('[Enquiry API] Email delivery error:', error);
    return res.status(503).json({
      success: false,
      message:
        'We could not deliver your enquiry email right now. Please try again shortly or reach us directly on +91 7755999944.',
    });
  }
});
