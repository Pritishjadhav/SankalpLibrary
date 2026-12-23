import { ID_PROOF_REQUIRES_BACK } from '../../src/schemas/studentProfileSchema';
import type { ID_PROOF_OPTIONS } from '../../src/schemas/studentProfileSchema';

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
  preparingFor?: string | null;
  highestEducation?: string | null;
  privacyAcknowledged?: boolean;
  hasPhoto: boolean;
  hasIdFront: boolean;
  hasIdBack: boolean;
}

export function calculateProfileCompletion(input: ProfileCompletionInput): {
  completionPercentage: number;
  isComplete: boolean;
} {
  const requiresBack =
    input.idProofType &&
    input.idProofType in ID_PROOF_REQUIRES_BACK
      ? ID_PROOF_REQUIRES_BACK[
          input.idProofType as (typeof ID_PROOF_OPTIONS)[number]
        ]
      : true;

  const checks: boolean[] = [
    Boolean(input.hasPhoto),
    Boolean(input.fullName?.trim()),
    Boolean(input.gender?.trim()),
    Boolean(input.dateOfBirth),
    Boolean(input.email?.trim()),
    Boolean(input.mobileNumber?.trim()),
    Boolean(input.whatsappNumber?.trim()),
    Boolean(input.residentialAddress?.trim()),
    Boolean(input.villageCity?.trim()),
    Boolean(input.taluka?.trim()),
    Boolean(input.district?.trim()),
    Boolean(input.state?.trim()),
    Boolean(input.pinCode?.trim()),
    Boolean(input.idProofType?.trim()),
    Boolean(input.hasIdFront),
    requiresBack ? Boolean(input.hasIdBack) : true,
    Boolean(input.preparingFor?.trim()),
    Boolean(input.highestEducation?.trim()),
    Boolean(input.privacyAcknowledged),
  ];

  const completed = checks.filter(Boolean).length;
  const completionPercentage = Math.round((completed / checks.length) * 100);
  const isComplete = completed === checks.length;

  return { completionPercentage, isComplete };
}
