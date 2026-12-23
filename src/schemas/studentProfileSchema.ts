import { z } from 'zod';
import { normalizeIndianMobile } from './enquirySchema';

export const GENDER_OPTIONS = [
  'Male',
  'Female',
  'Other',
  'Prefer not to say',
] as const;

export const ID_PROOF_OPTIONS = [
  'Aadhaar Card',
  'PAN Card',
  'Driving Licence',
  'Voter ID Card',
] as const;

export const ID_PROOF_REQUIRES_BACK: Record<
  (typeof ID_PROOF_OPTIONS)[number],
  boolean
> = {
  'Aadhaar Card': true,
  'PAN Card': false,
  'Driving Licence': true,
  'Voter ID Card': true,
};

export const EXAM_OPTIONS = [
  'UPSC',
  'MPSC',
  'Banking Examination',
  'SSC',
  'Railway Examination',
  'Police Bharti',
  'Army / Defence Examination',
  'Talathi Bharti',
  'Zilla Parishad Examination',
  'NEET',
  'JEE',
  'MHT-CET',
  'GATE',
  'CA / CS / CMA',
  'School Examination',
  'College / University Examination',
  'Other Competitive Examination',
  'General Study',
  'Other',
] as const;

export const EDUCATION_OPTIONS = [
  'Below 10th Standard',
  '10th Standard',
  '12th Standard',
  'ITI',
  'Diploma',
  'Undergraduate Degree',
  'Postgraduate Degree',
  'PhD / Doctorate',
  'Other',
] as const;

export const studentProfileSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name is required (at least 2 characters).')
      .max(100, 'Full name must not exceed 100 characters.'),
    gender: z
      .string()
      .min(1, 'Please select your gender.')
      .refine(
        (v) => (GENDER_OPTIONS as readonly string[]).includes(v),
        'Please select a valid gender option.',
      ),
    dateOfBirth: z
      .string()
      .min(1, 'Please select your date of birth.')
      .refine((v) => {
        const parsed = new Date(`${v}T00:00:00`);
        if (Number.isNaN(parsed.getTime())) return false;
        const today = new Date();
        today.setHours(23, 59, 59, 999);
        return parsed <= today;
      }, 'Date of birth cannot be in the future.'),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .min(1, 'Email address is required.')
      .email('Please enter a valid email address.'),
    mobileNumber: z
      .string()
      .trim()
      .min(1, 'Mobile number is required.')
      .refine(
        (v) => /^[6-9]\d{9}$/.test(normalizeIndianMobile(v)),
        'Please enter a valid 10-digit Indian mobile number.',
      ),
    whatsappSameAsMobile: z.boolean().default(false),
    whatsappNumber: z
      .string()
      .trim()
      .min(1, 'WhatsApp number is required.')
      .refine(
        (v) => /^[6-9]\d{9}$/.test(normalizeIndianMobile(v)),
        'Please enter a valid 10-digit Indian WhatsApp number.',
      ),

    residentialAddress: z
      .string()
      .trim()
      .min(5, 'Please enter your full residential address.')
      .max(300, 'Address must not exceed 300 characters.'),
    villageCity: z
      .string()
      .trim()
      .min(2, 'Please enter your village or city.')
      .max(100),
    taluka: z.string().trim().min(2, 'Please enter your taluka.').max(100),
    district: z
      .string()
      .trim()
      .min(2, 'Please enter your district.')
      .max(100),
    state: z.string().trim().min(2, 'Please enter your state.').max(100),
    pinCode: z
      .string()
      .trim()
      .regex(/^[1-9]\d{5}$/, 'Please enter a valid 6-digit Indian PIN code.'),

    idProofType: z
      .string()
      .min(1, 'Please select an identity verification document.')
      .refine(
        (v) => (ID_PROOF_OPTIONS as readonly string[]).includes(v),
        'Please select a valid ID proof option.',
      ),

    preparingFor: z
      .string()
      .min(1, 'Please select the examination you are preparing for.')
      .refine(
        (v) => (EXAM_OPTIONS as readonly string[]).includes(v),
        'Please select a valid examination option.',
      ),
    preparingForOther: z.string().trim().max(120).optional().or(z.literal('')),

    highestEducation: z
      .string()
      .min(1, 'Please select your highest completed education.')
      .refine(
        (v) => (EDUCATION_OPTIONS as readonly string[]).includes(v),
        'Please select a valid education option.',
      ),
    highestEducationOther: z
      .string()
      .trim()
      .max(120)
      .optional()
      .or(z.literal('')),
    courseName: z.string().trim().max(150).optional().or(z.literal('')),
    institutionName: z.string().trim().max(180).optional().or(z.literal('')),
    completionYear: z
      .string()
      .trim()
      .refine(
        (v) => !v || /^(19|20)\d{2}$/.test(v),
        'Please enter a valid 4-digit year (e.g., 2024).',
      )
      .optional()
      .or(z.literal('')),

    privacyAcknowledged: z
      .boolean()
      .refine(
        (v) => v === true,
        'Please acknowledge the privacy notice and identity document collection purpose.',
      ),
  })
  .superRefine((data, ctx) => {
    if (
      (data.preparingFor === 'Other' ||
        data.preparingFor === 'Other Competitive Examination') &&
      (!data.preparingForOther || data.preparingForOther.trim().length < 2)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['preparingForOther'],
        message: 'Please specify the examination name.',
      });
    }

    if (
      data.highestEducation === 'Other' &&
      (!data.highestEducationOther ||
        data.highestEducationOther.trim().length < 2)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['highestEducationOther'],
        message: 'Please specify your highest completed education.',
      });
    }
  });

export type StudentProfileInput = z.infer<typeof studentProfileSchema>;
