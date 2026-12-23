import { describe, expect, it } from 'vitest';
import { LIBRARY_CONFIG } from '../config/library';
import { enquirySchema, normalizeIndianMobile } from './enquirySchema';

describe('normalizeIndianMobile', () => {
  it('normalizes +91 and spaced numbers to 10 digits', () => {
    expect(normalizeIndianMobile('+91 7755999944')).toBe('7755999944');
    expect(normalizeIndianMobile('917755999944')).toBe('7755999944');
    expect(normalizeIndianMobile('07755999944')).toBe('7755999944');
    expect(normalizeIndianMobile('98765-43210')).toBe('9876543210');
  });
});

describe('enquirySchema', () => {
  it('accepts valid enquiry payload with +91 mobile number', () => {
    const result = enquirySchema.safeParse({
      fullName: 'Aarav Deshmukh',
      email: 'aarav@example.com',
      mobile: '+91 9876543210',
      service: 'Hall 1 – Combined Study Hall',
      message: 'Looking for morning study seat.',
      website: '',
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid Indian mobile numbers', () => {
    const result = enquirySchema.safeParse({
      fullName: 'Aarav Deshmukh',
      email: 'aarav@example.com',
      mobile: '1234567890',
      service: 'General Library Enquiry',
      website: '',
    });
    expect(result.success).toBe(false);
  });

  it('rejects honeypot spam submissions', () => {
    const result = enquirySchema.safeParse({
      fullName: 'Spam Bot',
      email: 'bot@example.com',
      mobile: '9876543210',
      service: 'General Library Enquiry',
      website: 'https://spam.example.com',
    });
    expect(result.success).toBe(false);
  });
});

describe('LIBRARY_CONFIG integrity', () => {
  it('has 3 study halls totaling 127 seats', () => {
    const total = LIBRARY_CONFIG.halls.reduce(
      (sum, hall) => sum + hall.seatingCapacity,
      0,
    );
    expect(LIBRARY_CONFIG.halls).toHaveLength(3);
    expect(total).toBe(127);
    expect(LIBRARY_CONFIG.capacity.totalSeats).toBe(127);
  });
});
