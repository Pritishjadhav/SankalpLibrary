import { describe, expect, it } from 'vitest';
import { calculateProfileCompletion } from '../../server/services/profileCompletionService';
import { studentSignUpSchema } from './authSchema';
import { studentProfileSchema } from './studentProfileSchema';

describe('studentSignUpSchema', () => {
  it('accepts valid registration data', () => {
    const res = studentSignUpSchema.safeParse({
      fullName: 'Riya Kulkarni',
      email: 'riya@example.com',
      password: 'Password123',
      confirmPassword: 'Password123',
    });
    expect(res.success).toBe(true);
  });

  it('rejects mismatched passwords', () => {
    const res = studentSignUpSchema.safeParse({
      fullName: 'Riya Kulkarni',
      email: 'riya@example.com',
      password: 'Password123',
      confirmPassword: 'Password999',
    });
    expect(res.success).toBe(false);
  });
});

describe('studentProfileSchema', () => {
  const baseValid = {
    fullName: 'Riya Kulkarni',
    gender: 'Female',
    dateOfBirth: '2003-05-14',
    email: 'riya@example.com',
    mobileNumber: '+91 9876543210',
    whatsappSameAsMobile: true,
    whatsappNumber: '+91 9876543210',
    residentialAddress: 'Near Post Office Road, Wada Road',
    villageCity: 'Rajgurunagar',
    taluka: 'Khed',
    district: 'Pune',
    state: 'Maharashtra',
    pinCode: '410505',
    idProofType: 'PAN Card',
    preparingFor: 'MPSC',
    preparingForOther: '',
    highestEducation: 'Undergraduate Degree',
    highestEducationOther: '',
    courseName: 'B.Sc.',
    institutionName: 'Savitribai Phule Pune University',
    completionYear: '2024',
    privacyAcknowledged: true,
  };

  it('accepts valid complete student profile', () => {
    expect(studentProfileSchema.safeParse(baseValid).success).toBe(true);
  });

  it('rejects future date of birth and invalid Indian PIN code', () => {
    const futureRes = studentProfileSchema.safeParse({
      ...baseValid,
      dateOfBirth: '2099-01-01',
    });
    expect(futureRes.success).toBe(false);

    const badPinRes = studentProfileSchema.safeParse({
      ...baseValid,
      pinCode: '01234',
    });
    expect(badPinRes.success).toBe(false);
  });

  it('accepts valid complete student profile without idProofType and calculates 100% completion', () => {
    const withoutId = { ...baseValid, idProofType: '' };
    expect(studentProfileSchema.safeParse(withoutId).success).toBe(true);
    const completion = calculateProfileCompletion({
      ...withoutId,
      hasPhoto: true,
    });
    expect(completion).toEqual({ completionPercentage: 100, isComplete: true });
  });
});
