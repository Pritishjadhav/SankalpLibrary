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
    idProofName: '',
    preparingFor: 'MPSC',
    preparingForOther: '',
    highestEducation: 'Undergraduate Degree',
    highestEducationOther: '',
    courseName: 'B.Sc.',
    institutionName: 'Savitribai Phule Pune University',
    educationOngoing: false,
    completionYear: '2024',
    privacyAcknowledged: true,
  };

  it('accepts valid complete student profile and calculates 100% completion', () => {
    expect(studentProfileSchema.safeParse(baseValid).success).toBe(true);
    const completion = calculateProfileCompletion({
      ...baseValid,
      hasPhoto: true,
      hasIdFront: true,
    });
    expect(completion).toEqual({ completionPercentage: 100, isComplete: true });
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

  it('enforces mandatory identity document type and idProofName when Other', () => {
    expect(
      studentProfileSchema.safeParse({ ...baseValid, idProofType: '' }).success,
    ).toBe(false);
    expect(
      studentProfileSchema.safeParse({
        ...baseValid,
        idProofType: 'Other',
        idProofName: '',
      }).success,
    ).toBe(false);
    expect(
      studentProfileSchema.safeParse({
        ...baseValid,
        idProofType: 'Other',
        idProofName: 'Voter ID Card',
      }).success,
    ).toBe(true);
  });

  it('enforces mandatory Section D examination and custom examination name', () => {
    expect(
      studentProfileSchema.safeParse({ ...baseValid, preparingFor: '' }).success,
    ).toBe(false);
    expect(
      studentProfileSchema.safeParse({
        ...baseValid,
        preparingFor: 'Other',
        preparingForOther: '',
      }).success,
    ).toBe(false);
    expect(
      studentProfileSchema.safeParse({
        ...baseValid,
        preparingFor: 'Other',
        preparingForOther: 'State Civil Services',
      }).success,
    ).toBe(true);
  });

  it('enforces mandatory Section E educational fields and handles ongoing education', () => {
    expect(
      studentProfileSchema.safeParse({ ...baseValid, courseName: '' }).success,
    ).toBe(false);
    expect(
      studentProfileSchema.safeParse({ ...baseValid, institutionName: '   ' })
        .success,
    ).toBe(false);
    expect(
      studentProfileSchema.safeParse({ ...baseValid, completionYear: '2099' })
        .success,
    ).toBe(false);
    expect(
      studentProfileSchema.safeParse({
        ...baseValid,
        educationOngoing: true,
        completionYear: '',
      }).success,
    ).toBe(true);

    const incomplete = calculateProfileCompletion({
      ...baseValid,
      courseName: '',
      hasPhoto: true,
      hasIdFront: true,
    });
    expect(incomplete.isComplete).toBe(false);
    expect(incomplete.completionPercentage).toBeLessThan(100);
  });
});
