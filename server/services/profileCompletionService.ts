export interface ProfileCompletionInput {
  fullName?: string | null;
  gender?: string | null;
  dateOfBirth?: Date | string | null;
  email?: string | null;
  mobileNumber?: string | null;
  whatsappNumber?: string | null;
  residentialAddress?: string | null;
  villageCity?: string | null;
  taluka?: string | null;
  district?: string | null;
  state?: string | null;
  pinCode?: string | null;
  idProofType?: string | null;
  idProofName?: string | null;
  preparingFor?: string | null;
  preparingForOther?: string | null;
  highestEducation?: string | null;
  highestEducationOther?: string | null;
  courseName?: string | null;
  institutionName?: string | null;
  completionYear?: string | null;
  educationOngoing?: boolean;
  privacyAcknowledged?: boolean;
  hasPhoto: boolean;
  hasIdFront?: boolean;
  hasIdBack?: boolean;
}

export interface ProfileCompletionDetails {
  completionPercentage: number;
  isComplete: boolean;
  completedSections: string[];
  incompleteSections: string[];
  missingFields: string[];
}

export function isCompletionYearValid(
  completionYear?: string | null,
  educationOngoing?: boolean,
): boolean {
  if (educationOngoing) {
    if (!completionYear || !completionYear.trim()) return true;
    const yr = Number(completionYear.trim());
    const currentYear = new Date().getFullYear();
    return /^(19|20)\d{2}$/.test(completionYear.trim()) && yr >= currentYear && yr <= currentYear + 10;
  }
  const trimmed = (completionYear || '').trim();
  if (!/^(19|20)\d{2}$/.test(trimmed)) return false;
  const yr = Number(trimmed);
  const currentYear = new Date().getFullYear();
  return yr >= 1950 && yr <= currentYear;
}

export function calculateProfileCompletionDetailed(
  input: ProfileCompletionInput,
): ProfileCompletionDetails {
  const hasExamOther =
    input.preparingFor === 'Other' ||
    input.preparingFor === 'Other Competitive Examination';
  const examComplete =
    Boolean(input.preparingFor?.trim()) &&
    (!hasExamOther || Boolean(input.preparingForOther?.trim()));

  const hasEduOther = input.highestEducation === 'Other';
  const highestEduComplete =
    Boolean(input.highestEducation?.trim()) &&
    (!hasEduOther || Boolean(input.highestEducationOther?.trim()));
  const courseComplete = Boolean(input.courseName?.trim());
  const institutionComplete = Boolean(input.institutionName?.trim());
  const yearComplete = isCompletionYearValid(
    input.completionYear,
    input.educationOngoing,
  );

  const idType = (input.idProofType || '').trim();
  const idTypeComplete =
    Boolean(idType) &&
    (idType !== 'Other' || Boolean(input.idProofName?.trim()));

  const checks: Array<{ key: string; ok: boolean }> = [
    { key: 'Profile Photograph', ok: Boolean(input.hasPhoto) },
    { key: 'Identity Verification Document', ok: Boolean(input.hasIdFront) },
    { key: 'Confirmed Identity Document Type', ok: idTypeComplete },
    { key: 'Full Name', ok: Boolean(input.fullName?.trim()) },
    { key: 'Gender', ok: Boolean(input.gender?.trim()) },
    { key: 'Date of Birth', ok: Boolean(input.dateOfBirth) },
    { key: 'Email Address', ok: Boolean(input.email?.trim()) },
    { key: 'Mobile Number', ok: Boolean(input.mobileNumber?.trim()) },
    { key: 'WhatsApp Number', ok: Boolean(input.whatsappNumber?.trim()) },
    { key: 'Residential Address', ok: Boolean(input.residentialAddress?.trim()) },
    { key: 'Village / City', ok: Boolean(input.villageCity?.trim()) },
    { key: 'Taluka', ok: Boolean(input.taluka?.trim()) },
    { key: 'District', ok: Boolean(input.district?.trim()) },
    { key: 'State', ok: Boolean(input.state?.trim()) },
    { key: 'PIN Code', ok: Boolean(input.pinCode?.trim()) },
    { key: 'Competitive Examination Preparation', ok: examComplete },
    { key: 'Highest Completed Education', ok: highestEduComplete },
    { key: 'Course / Degree Name', ok: courseComplete },
    { key: 'School / College / University Name', ok: institutionComplete },
    { key: 'Year of Completion / Ongoing Status', ok: yearComplete },
    { key: 'Privacy Consent', ok: Boolean(input.privacyAcknowledged) },
  ];

  const completed = checks.filter((c) => c.ok).length;
  const completionPercentage = Math.round((completed / checks.length) * 100);
  const isComplete = completed === checks.length;
  const missingFields = checks.filter((c) => !c.ok).map((c) => c.key);

  const sectionChecks: Array<{ name: string; ok: boolean }> = [
    { name: 'Profile Photograph', ok: Boolean(input.hasPhoto) },
    {
      name: 'Personal Information',
      ok:
        Boolean(input.fullName?.trim()) &&
        Boolean(input.gender?.trim()) &&
        Boolean(input.dateOfBirth) &&
        Boolean(input.email?.trim()) &&
        Boolean(input.mobileNumber?.trim()) &&
        Boolean(input.whatsappNumber?.trim()),
    },
    {
      name: 'Residential Address',
      ok:
        Boolean(input.residentialAddress?.trim()) &&
        Boolean(input.villageCity?.trim()) &&
        Boolean(input.taluka?.trim()) &&
        Boolean(input.district?.trim()) &&
        Boolean(input.state?.trim()) &&
        Boolean(input.pinCode?.trim()),
    },
    {
      name: 'Identity Verification Document',
      ok: Boolean(input.hasIdFront) && idTypeComplete,
    },
    { name: 'Competitive Examination Preparation', ok: examComplete },
    {
      name: 'Educational Information',
      ok:
        highestEduComplete &&
        courseComplete &&
        institutionComplete &&
        yearComplete,
    },
    { name: 'Privacy Consent', ok: Boolean(input.privacyAcknowledged) },
  ];

  const completedSections = sectionChecks
    .filter((s) => s.ok)
    .map((s) => s.name);
  const incompleteSections = sectionChecks
    .filter((s) => !s.ok)
    .map((s) => s.name);

  return {
    completionPercentage,
    isComplete,
    completedSections,
    incompleteSections,
    missingFields,
  };
}

export function calculateProfileCompletion(input: ProfileCompletionInput): {
  completionPercentage: number;
  isComplete: boolean;
} {
  const { completionPercentage, isComplete } =
    calculateProfileCompletionDetailed(input);
  return { completionPercentage, isComplete };
}
