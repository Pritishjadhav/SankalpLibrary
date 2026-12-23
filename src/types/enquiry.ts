import type { EnquiryServiceOption } from '../config/library';

export interface EnquiryFormValues {
  fullName: string;
  email: string;
  mobile: string;
  service: EnquiryServiceOption | '';
  otherService?: string;
  message?: string;
  website?: string; // Honeypot field for spam protection
}

export interface EnquiryApiResponse {
  success: boolean;
  message: string;
  errors?: Record<string, string[]>;
}
