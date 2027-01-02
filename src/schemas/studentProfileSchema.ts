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
  'Passport',
  'College ID Card',
  'Other',
] as const;

export type IdProofTypeOption = (typeof ID_PROOF_OPTIONS)[number];

export const ID_PROOF_REQUIRES_BACK: Record<string, boolean> = {
  'Aadhaar Card': true,
  'PAN Card': false,
  'Driving Licence': true,
  Passport: true,
  'College ID Card': false,
  'Voter ID Card': true,
  Other: false,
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
  'Other / General Studies',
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

export function isValidCompletionYearValue(
  value: string | undefined | null,
  educationOngoing: boolean,
): boolean {
  const trimmed = (value || '').trim();
  const currentYear = new Date().getFullYear();

  if (educationOngoing) {
    if (!trimmed) return true;
    if (!/^(19|20)\d{2}$/.test(trimmed)) return false;
    const yr = Number(trimmed);
    return yr >= currentYear && yr <= currentYear + 10;
  }

  if (!/^(19|20)\d{2}$/.test(trimmed)) return false;
  const yr = Number(trimmed);
  return yr >= 1950 && yr <= currentYear;
}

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
      .trim()
      .min(1, 'Please upload your identity document and confirm its type.'),
    detectedIdProofType: z.string().trim().max(80).optional().or(z.literal('')),
    idProofName: z.string().trim().max(120).optional().or(z.literal('')),
    idDetectionStatus: z.string().trim().max(40).optional().or(z.literal('')),
    idOcrStatus: z.string().trim().max(40).optional().or(z.literal('')),
    idConfirmedByStudent: z.boolean().default(false),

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
    courseName: z
      .string()
      .trim()
      .min(2, 'Please enter your course or degree name.')
      .max(150, 'Course or degree name must not exceed 150 characters.'),
    institutionName: z
      .string()
      .trim()
      .min(2, 'Please enter your school, college or university name.')
      .max(180, 'Institution name must not exceed 180 characters.'),
    educationOngoing: z.boolean().default(false),
    completionYear: z
      .string()
      .trim()
      .max(4, 'Please enter a valid 4-digit year.')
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
      data.idProofType === 'Other' &&
      (!data.idProofName || data.idProofName.trim().length < 2)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['idProofName'],
        message: 'Please enter the identity proof name.',
      });
    }

    if (
      (data.preparingFor === 'Other' ||
        data.preparingFor === 'Other Competitive Examination' ||
        data.preparingFor === 'Other / General Studies') &&
      (!data.preparingForOther || data.preparingForOther.trim().length < 2)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['preparingForOther'],
        message: 'Please enter your examination name.',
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

    if (!isValidCompletionYearValue(data.completionYear, data.educationOngoing)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['completionYear'],
        message:
          'Please enter a valid year of completion or indicate that your education is ongoing.',
      });
    }
  });

export const studentProfileDraftSchema = z.object({
  fullName: z.string().trim().max(100).optional().or(z.literal('')),
  gender: z.string().trim().max(40).optional().or(z.literal('')),
  dateOfBirth: z.string().trim().max(20).optional().or(z.literal('')),
  email: z.string().trim().toLowerCase().max(150).optional().or(z.literal('')),
  mobileNumber: z.string().trim().max(20).optional().or(z.literal('')),
  whatsappSameAsMobile: z.boolean().default(false),
  whatsappNumber: z.string().trim().max(20).optional().or(z.literal('')),
  residentialAddress: z.string().trim().max(300).optional().or(z.literal('')),
  villageCity: z.string().trim().max(100).optional().or(z.literal('')),
  taluka: z.string().trim().max(100).optional().or(z.literal('')),
  district: z.string().trim().max(100).optional().or(z.literal('')),
  state: z.string().trim().max(100).optional().or(z.literal('')),
  pinCode: z.string().trim().max(10).optional().or(z.literal('')),
  idProofType: z.string().trim().max(80).optional().or(z.literal('')),
  detectedIdProofType: z.string().trim().max(80).optional().or(z.literal('')),
  idProofName: z.string().trim().max(120).optional().or(z.literal('')),
  idDetectionStatus: z.string().trim().max(40).optional().or(z.literal('')),
  idOcrStatus: z.string().trim().max(40).optional().or(z.literal('')),
  idConfirmedByStudent: z.boolean().default(false),
  preparingFor: z.string().trim().max(100).optional().or(z.literal('')),
  preparingForOther: z.string().trim().max(120).optional().or(z.literal('')),
  highestEducation: z.string().trim().max(100).optional().or(z.literal('')),
  highestEducationOther: z.string().trim().max(120).optional().or(z.literal('')),
  courseName: z.string().trim().max(150).optional().or(z.literal('')),
  institutionName: z.string().trim().max(180).optional().or(z.literal('')),
  educationOngoing: z.boolean().default(false),
  completionYear: z.string().trim().max(4).optional().or(z.literal('')),
  privacyAcknowledged: z.boolean().default(false),
});

export type StudentProfileInput = z.infer<typeof studentProfileSchema>;
export type StudentProfileDraftInput = z.infer<typeof studentProfileDraftSchema>;
