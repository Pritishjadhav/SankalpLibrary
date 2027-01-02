export type DetectedDocumentType =
  | 'Aadhaar Card'
  | 'PAN Card'
  | 'Driving Licence'
  | 'Passport'
  | 'College ID Card'
  | 'Other';

export type DocumentDetectionStatus =
  | 'DETECTED'
  | 'UNCERTAIN'
  | 'FAILED'
  | 'MANUAL';

export type DocumentOcrStatus = 'EXTRACTED' | 'PARTIAL' | 'FAILED' | 'SKIPPED';

export interface ExtractedProfileFields {
  fullName?: string;
  dateOfBirth?: string; // YYYY-MM-DD
  dateOfBirthDisplay?: string; // DD/MM/YYYY
  yearOfBirth?: string; // YYYY only, never invented into full DOB
  gender?: 'Male' | 'Female' | 'Other';
  residentialAddress?: string;
  villageCity?: string;
  taluka?: string;
  district?: string;
  state?: string;
  pinCode?: string;
  institutionName?: string;
  courseName?: string;
  idProofName?: string;
}

export interface DocumentAnalysisResult {
  detectionStatus: DocumentDetectionStatus;
  ocrStatus: DocumentOcrStatus;
  detectedType: DetectedDocumentType | null;
  confidence: number;
  matchedIndicators: string[];
  fields: ExtractedProfileFields;
  uncertainFields: string[];
  missingFields: string[];
}

const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Chandigarh',
  'Puducherry',
];

/**
 * Removes sensitive government ID numbers (Aadhaar, PAN, DL, Passport)
 * so they are never extracted into profile fields or retained.
 */
export function stripSensitiveDocumentNumbers(text: string): string {
  return text
    .replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g, ' ') // Aadhaar 12-digit
    .replace(/\b[X*]{4}\s?[X*]{4}\s?\d{4}\b/gi, ' ') // Masked Aadhaar
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, ' ') // PAN
    .replace(/\b[A-Z]{2}[- ]?\d{2}[- ]?(?:19|20)\d{2}\d{5,7}\b/gi, ' ') // Driving Licence
    .replace(/\b[A-Z]\d{7}\b/g, ' '); // Passport number
}

function normalizeDateToIso(
  day: number,
  month: number,
  year: number,
): { iso: string; display: string } | null {
  if (year < 1940 || year > new Date().getFullYear()) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const candidate = new Date(Date.UTC(year, month - 1, day));
  if (
    candidate.getUTCFullYear() !== year ||
    candidate.getUTCMonth() !== month - 1 ||
    candidate.getUTCDate() !== day
  ) {
    return null;
  }
  const dd = String(day).padStart(2, '0');
  const mm = String(month).padStart(2, '0');
  return {
    iso: `${year}-${mm}-${dd}`,
    display: `${dd}/${mm}/${year}`,
  };
}

function extractDobOrYob(text: string): {
  dateOfBirth?: string;
  dateOfBirthDisplay?: string;
  yearOfBirth?: string;
} {
  // Look for explicit DOB/Date of Birth lines first
  const dobLineMatch = text.match(
    /(?:DOB|D\.O\.B\.|Date\s*of\s*Birth|जन्म\s*तारीख|जन्म\s*दिनांक|Birth\s*Date)\s*[:\-/]?\s*(\d{2})[./-](\d{2})[./-](\d{4})/i,
  );
  if (dobLineMatch) {
    const parsed = normalizeDateToIso(
      Number(dobLineMatch[1]),
      Number(dobLineMatch[2]),
      Number(dobLineMatch[3]),
    );
    if (parsed) {
      return {
        dateOfBirth: parsed.iso,
        dateOfBirthDisplay: parsed.display,
      };
    }
  }

  // Fallback general DD/MM/YYYY anywhere in document
  const genericDateMatch = text.match(/\b(\d{2})[./-](\d{2})[./-]((?:19|20)\d{2})\b/);
  if (genericDateMatch) {
    const parsed = normalizeDateToIso(
      Number(genericDateMatch[1]),
      Number(genericDateMatch[2]),
      Number(genericDateMatch[3]),
    );
    if (parsed) {
      return {
        dateOfBirth: parsed.iso,
        dateOfBirthDisplay: parsed.display,
      };
    }
  }

  // Year of birth only (do not invent full DOB)
  const yobMatch = text.match(
    /(?:Year\s*of\s*Birth|YOB|जन्म\s*वर्ष)\s*[:\-/]?\s*((?:19|20)\d{2})/i,
  );
  if (yobMatch) {
    return { yearOfBirth: yobMatch[1] };
  }

  return {};
}

function extractGender(text: string): 'Male' | 'Female' | 'Other' | undefined {
  if (/\b(?:FEMALE|महिला|स्त्री)\b/i.test(text) || /\/\s*F\b/.test(text)) {
    return 'Female';
  }
  if (/\b(?:MALE|पुरुष)\b/i.test(text) || /\/\s*M\b/.test(text)) {
    return 'Male';
  }
  if (/\b(?:TRANSGENDER|OTHER)\b/i.test(text)) {
    return 'Other';
  }
  return undefined;
}

function cleanNameLine(line: string): string {
  return line
    .replace(/[^a-zA-Z\s.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isLikelyPersonName(line: string): boolean {
  const cleaned = cleanNameLine(line);
  if (cleaned.length < 4 || cleaned.length > 60) return false;
  const lower = cleaned.toLowerCase();
  const forbidden = [
    'government',
    'india',
    'authority',
    'unique',
    'identification',
    'income',
    'tax',
    'department',
    'permanent',
    'account',
    'number',
    'driving',
    'licence',
    'license',
    'transport',
    'republic',
    'passport',
    'college',
    'university',
    'institute',
    'student',
    'identity',
    'card',
    'maharashtra',
    'address',
    'dob',
    'date of birth',
    'male',
    'female',
    'father',
    'husband',
    'signature',
    'valid',
    'issue',
    'expiry',
    'election',
    'commission',
  ];
  if (forbidden.some((word) => lower.includes(word))) return false;
  const words = cleaned.split(' ').filter((w) => w.length >= 2);
  return words.length >= 2 && words.length <= 5;
}

function extractName(
  lines: string[],
  docType: DetectedDocumentType,
): string | undefined {
  // Explicit label match first
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const explicit = line.match(
      /(?:^|\b)(?:Student\s*Name|Full\s*Name|Name)\s*[:\-]\s*(.+)$/i,
    );
    if (explicit && isLikelyPersonName(explicit[1])) {
      return cleanNameLine(explicit[1]);
    }
    if (
      /^(?:Student\s*Name|Full\s*Name|Name)\s*[:\-]?$/i.test(line.trim()) &&
      lines[i + 1] &&
      isLikelyPersonName(lines[i + 1])
    ) {
      return cleanNameLine(lines[i + 1]);
    }
  }

  // For PAN Card, name typically appears right after "Income Tax Department" / "Govt. of India"
  if (docType === 'PAN Card') {
    for (let i = 0; i < lines.length; i++) {
      if (
        /income\s*tax|govt\.?\s*of\s*india/i.test(lines[i]) &&
        lines[i + 1] &&
        isLikelyPersonName(lines[i + 1])
      ) {
        return cleanNameLine(lines[i + 1]);
      }
    }
  }

  // For Aadhaar, name often appears right above DOB/YOB line
  if (docType === 'Aadhaar Card') {
    for (let i = 1; i < lines.length; i++) {
      if (/(?:DOB|Date\s*of\s*Birth|Year\s*of\s*Birth|YOB)/i.test(lines[i])) {
        if (isLikelyPersonName(lines[i - 1])) {
          return cleanNameLine(lines[i - 1]);
        }
        if (i >= 2 && isLikelyPersonName(lines[i - 2])) {
          return cleanNameLine(lines[i - 2]);
        }
      }
    }
  }

  // Generic fallback: first clean line that looks like a person's full name
  for (const line of lines) {
    if (isLikelyPersonName(line)) {
      return cleanNameLine(line);
    }
  }
  return undefined;
}

function extractAddressFields(text: string, lines: string[]): {
  residentialAddress?: string;
  villageCity?: string;
  taluka?: string;
  district?: string;
  state?: string;
  pinCode?: string;
} {
  const result: {
    residentialAddress?: string;
    villageCity?: string;
    taluka?: string;
    district?: string;
    state?: string;
    pinCode?: string;
  } = {};

  const pinMatch = text.match(/\b([1-9]\d{5})\b/);
  if (pinMatch) {
    result.pinCode = pinMatch[1];
  }

  const lowerText = text.toLowerCase();
  const matchedState = INDIAN_STATES.find((st) =>
    lowerText.includes(st.toLowerCase()),
  );
  if (matchedState) {
    result.state = matchedState;
  }

  const talukaMatch = text.match(
    /(?:Taluka|Tal\.?|Tehsil|Tahsil)\s*[:\-]?\s*([A-Za-z][A-Za-z\s]{1,35})/i,
  );
  if (talukaMatch) {
    result.taluka = talukaMatch[1].split(/[,\n]/)[0].trim();
  }

  const distMatch = text.match(
    /(?:District|Dist\.?)\s*[:\-]?\s*([A-Za-z][A-Za-z\s]{1,35})/i,
  );
  if (distMatch) {
    result.district = distMatch[1].split(/[,\n]/)[0].trim();
  }

  const cityMatch = text.match(
    /(?:City|Village|Town|Post|At\s*Post)\s*[:\-]?\s*([A-Za-z][A-Za-z\s]{1,35})/i,
  );
  if (cityMatch) {
    result.villageCity = cityMatch[1].split(/[,\n]/)[0].trim();
  }

  const addrIdx = lines.findIndex((l) =>
    /\b(?:Address|पत्ता|पता)\b/i.test(l),
  );
  if (addrIdx >= 0) {
    const snippet = lines
      .slice(addrIdx, addrIdx + 4)
      .join(', ')
      .replace(/^.*?(?:Address|पत्ता|पता)\s*[:\-]?\s*/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (snippet.length >= 8) {
      result.residentialAddress = snippet.slice(0, 280);
    }
  }

  return result;
}

function extractCollegeFields(lines: string[]): {
  institutionName?: string;
  courseName?: string;
} {
  const result: { institutionName?: string; courseName?: string } = {};
  const instLine = lines.find((l) =>
    /(?:College|University|Institute|Vidyalaya|Mahavidyalaya|Polytechnic|Academy)/i.test(
      l,
    ),
  );
  if (instLine) {
    result.institutionName = instLine.trim().slice(0, 160);
  }

  for (const line of lines) {
    const courseMatch = line.match(
      /(?:Course|Class|Degree|Department|Dept\.?|Branch|Stream)\s*[:\-]\s*(.+)$/i,
    );
    if (courseMatch && courseMatch[1].trim().length >= 2) {
      result.courseName = courseMatch[1].trim().slice(0, 140);
      break;
    }
  }
  return result;
}

/**
 * Classifies an identity document using multi-indicator confidence scoring.
 * Never guesses a category from a single weak keyword alone.
 */
export function classifyIdentityDocument(rawText: string): {
  detectedType: DetectedDocumentType | null;
  detectionStatus: DocumentDetectionStatus;
  confidence: number;
  matchedIndicators: string[];
  suggestedOtherName?: string;
} {
  const text = rawText || '';
  const lower = text.toLowerCase();

  if (text.trim().length < 10) {
    return {
      detectedType: null,
      detectionStatus: 'FAILED',
      confidence: 0,
      matchedIndicators: [],
    };
  }

  type Candidate = {
    type: DetectedDocumentType;
    score: number;
    indicators: string[];
  };

  const candidates: Candidate[] = [];

  // 1. Aadhaar Card
  {
    const indicators: string[] = [];
    let score = 0;
    if (lower.includes('unique identification authority of india')) {
      score += 0.45;
      indicators.push('Unique Identification Authority of India');
    }
    if (/\buidai\b/i.test(text)) {
      score += 0.35;
      indicators.push('UIDAI');
    }
    if (lower.includes('government of india') || text.includes('भारत सरकार')) {
      score += 0.2;
      indicators.push('Government of India');
    }
    if (/\baadhaar\b/i.test(text) || text.includes('आधार')) {
      score += 0.35;
      indicators.push('Aadhaar');
    }
    if (/\b\d{4}\s?\d{4}\s?\d{4}\b/.test(text) || /\b[X*]{4}\s?[X*]{4}\s?\d{4}\b/i.test(text)) {
      score += 0.2;
      indicators.push('12-digit Aadhaar format');
    }
    candidates.push({ type: 'Aadhaar Card', score, indicators });
  }

  // 2. PAN Card
  {
    const indicators: string[] = [];
    let score = 0;
    if (lower.includes('income tax department') || text.includes('आयकर विभाग')) {
      score += 0.45;
      indicators.push('Income Tax Department');
    }
    if (lower.includes('permanent account number')) {
      score += 0.45;
      indicators.push('Permanent Account Number');
    }
    if (lower.includes('govt. of india') || lower.includes('government of india')) {
      score += 0.15;
      indicators.push('Govt. of India');
    }
    if (/\b[A-Z]{5}\d{4}[A-Z]\b/.test(text)) {
      score += 0.25;
      indicators.push('PAN format');
    }
    candidates.push({ type: 'PAN Card', score, indicators });
  }

  // 3. Driving Licence
  {
    const indicators: string[] = [];
    let score = 0;
    if (/driving\s*licen[cs]e/i.test(text)) {
      score += 0.45;
      indicators.push('Driving Licence');
    }
    if (
      lower.includes('transport department') ||
      lower.includes('motor vehicles') ||
      lower.includes('rto')
    ) {
      score += 0.35;
      indicators.push('Transport / Motor Vehicles Department');
    }
    if (lower.includes('union of india') || lower.includes('maharashtra state')) {
      score += 0.15;
      indicators.push('Issuing authority');
    }
    if (/\b[A-Z]{2}[- ]?\d{2}[- ]?(?:19|20)\d{2}\d{5,7}\b/i.test(text)) {
      score += 0.25;
      indicators.push('DL number pattern');
    }
    candidates.push({ type: 'Driving Licence', score, indicators });
  }

  // 4. Passport
  {
    const indicators: string[] = [];
    let score = 0;
    if (lower.includes('republic of india') || text.includes('भारत गणराज्य')) {
      score += 0.4;
      indicators.push('Republic of India');
    }
    if (/\bpassport\b/i.test(text) || text.includes('पासपोर्ट')) {
      score += 0.4;
      indicators.push('Passport');
    }
    if (/\bnationality\b/i.test(text) && /\bind\b/i.test(text)) {
      score += 0.2;
      indicators.push('Nationality IND');
    }
    if (/\bp<ind/i.test(text)) {
      score += 0.3;
      indicators.push('MRZ Passport header');
    }
    candidates.push({ type: 'Passport', score, indicators });
  }

  // 5. College ID Card
  {
    const indicators: string[] = [];
    let score = 0;
    if (
      /(?:college|university|institute|vidyalaya|mahavidyalaya|polytechnic)/i.test(
        text,
      )
    ) {
      score += 0.35;
      indicators.push('Educational institution name');
    }
    if (
      /(?:student\s*identity\s*card|student\s*id|identity\s*card|id\s*card)/i.test(
        text,
      )
    ) {
      score += 0.35;
      indicators.push('Student Identity Card');
    }
    if (/(?:course|department|academic\s*year|roll\s*no|prn|semester|class)/i.test(text)) {
      score += 0.25;
      indicators.push('Academic details');
    }
    candidates.push({ type: 'College ID Card', score, indicators });
  }

  // 6. Other known identity cards (Voter ID, Employee ID, Govt ID)
  let suggestedOtherName: string | undefined;
  if (
    lower.includes('election commission of india') ||
    lower.includes('elector photo identity card') ||
    lower.includes('voter id')
  ) {
    suggestedOtherName = 'Voter ID Card';
  } else if (lower.includes('employee id') || lower.includes('staff identity')) {
    suggestedOtherName = 'Employee ID Card';
  } else if (lower.includes('government identity') || lower.includes('govt. identity')) {
    suggestedOtherName = 'Government Identity Card';
  }

  candidates.sort((a, b) => b.score - a.score);
  const top = candidates[0];

  // Require >= 2 indicators and >= 0.55 confidence to auto-classify a standard type
  if (top && top.indicators.length >= 2 && top.score >= 0.55) {
    return {
      detectedType: top.type,
      detectionStatus: 'DETECTED',
      confidence: Math.min(1, Number(top.score.toFixed(2))),
      matchedIndicators: top.indicators,
    };
  }

  if (suggestedOtherName) {
    return {
      detectedType: 'Other',
      detectionStatus: 'DETECTED',
      confidence: 0.7,
      matchedIndicators: [suggestedOtherName],
      suggestedOtherName,
    };
  }

  return {
    detectedType: null,
    detectionStatus: 'UNCERTAIN',
    confidence: top ? Math.min(0.5, Number(top.score.toFixed(2))) : 0,
    matchedIndicators: top?.indicators ?? [],
  };
}

/**
 * Runs classification and extracts only allowed, non-sensitive student profile fields.
 */
export function analyzeDocumentText(rawText: string): DocumentAnalysisResult {
  const classification = classifyIdentityDocument(rawText);
  const sanitizedText = stripSensitiveDocumentNumbers(rawText);
  const lines = sanitizedText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const effectiveType: DetectedDocumentType =
    classification.detectedType ?? 'Other';

  const fields: ExtractedProfileFields = {};
  const dobInfo = extractDobOrYob(sanitizedText);
  if (dobInfo.dateOfBirth) {
    fields.dateOfBirth = dobInfo.dateOfBirth;
    fields.dateOfBirthDisplay = dobInfo.dateOfBirthDisplay;
  } else if (dobInfo.yearOfBirth) {
    fields.yearOfBirth = dobInfo.yearOfBirth;
  }

  const name = extractName(lines, effectiveType);
  if (name) fields.fullName = name;

  const gender = extractGender(sanitizedText);
  if (gender) fields.gender = gender;

  if (
    effectiveType === 'Aadhaar Card' ||
    effectiveType === 'Driving Licence' ||
    effectiveType === 'Passport' ||
    effectiveType === 'Other'
  ) {
    const addr = extractAddressFields(sanitizedText, lines);
    Object.assign(fields, addr);
  }

  if (effectiveType === 'College ID Card') {
    const college = extractCollegeFields(lines);
    Object.assign(fields, college);
  }

  if (classification.suggestedOtherName) {
    fields.idProofName = classification.suggestedOtherName;
  }

  const uncertainFields: string[] = [];
  if (fields.yearOfBirth && !fields.dateOfBirth) {
    uncertainFields.push('Date of Birth (only Year of Birth detected)');
  }

  const missingFields: string[] = [];
  if (!fields.fullName) missingFields.push('Full Name');
  if (!fields.dateOfBirth) missingFields.push('Date of Birth');
  if (
    effectiveType !== 'PAN Card' &&
    effectiveType !== 'College ID Card' &&
    !fields.residentialAddress
  ) {
    missingFields.push('Residential Address');
  }

  const extractedCount = Object.values(fields).filter(Boolean).length;
  const ocrStatus: DocumentOcrStatus =
    rawText.trim().length < 10
      ? 'FAILED'
      : extractedCount >= 2
        ? 'EXTRACTED'
        : 'PARTIAL';

  return {
    detectionStatus: classification.detectionStatus,
    ocrStatus,
    detectedType: classification.detectedType,
    confidence: classification.confidence,
    matchedIndicators: classification.matchedIndicators,
    fields,
    uncertainFields,
    missingFields,
  };
}
