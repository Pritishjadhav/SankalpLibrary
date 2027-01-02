export type DetectedDocumentType =
  | 'Aadhaar Card'
  | 'PAN Card'
  | 'Driving Licence'
  | 'Passport'
  | 'College ID Card'
  | 'Voter ID Card'
  | 'Other';

export type DocumentDetectionStatus =
  | 'DETECTED'
  | 'UNCERTAIN'
  | 'INVALID'
  | 'UNREADABLE'
  | 'FAILED'
  | 'MANUAL';

export interface DocumentClassificationResult {
  detectionStatus: DocumentDetectionStatus;
  detectedType: DetectedDocumentType | null;
  confidence: number;
  matchedIndicators: string[];
  suggestedOtherName?: string;
  rejectionReason?: string;
}

/**
 * Detects clearly non-identity documents such as payment receipts,
 * UPI screenshots, bank transfers, invoices, shopping bills, and fee receipts.
 */
export function detectInvalidNonIdentityDocument(rawText: string): {
  isInvalid: boolean;
  reason?: string;
  matchedSignals: string[];
} {
  const text = rawText || '';
  const strongSignals: string[] = [];
  const generalSignals: string[] = [];

  const strongPatterns: Array<[RegExp, string]> = [
    [/\bpayment\s*(?:successful|completed|receipt|confirmation)\b/i, 'Payment receipt'],
    [/\b(?:tax\s*invoice|gst\s*invoice|sales\s*invoice|invoice\s*(?:no|number|#))\b/i, 'Invoice'],
    [/\b(?:fee\s*receipt|tuition\s*fee|admission\s*fee|library\s*fee|cash\s*receipt)\b/i, 'Fee receipt'],
    [/\b(?:upi\s*(?:transaction|ref|reference|id)|utr\s*(?:no|number|:)|transaction\s*(?:id|successful|ref))\b/i, 'UPI / Transaction'],
    [/\b(?:phonepe|google\s*pay|gpay|paytm|bhim\s*upi)\b/i, 'UPI App screenshot'],
    [/\b(?:debited\s*from|credited\s*to|paid\s*to|transfer\s*to|banking\s*name)\b/i, 'Bank transfer'],
  ];

  for (const [pattern, label] of strongPatterns) {
    if (pattern.test(text)) {
      strongSignals.push(label);
    }
  }

  const generalPatterns: Array<[RegExp, string]> = [
    [/\b(?:receipt\s*(?:no|number|#)|bill\s*(?:no|number|#))\b/i, 'Receipt/Bill number'],
    [/\b(?:subtotal|grand\s*total|total\s*amount|amount\s*paid|balance\s*due|net\s*payable)\b/i, 'Total amount'],
    [/\b(?:cgst|sgst|igst|gstin)\b/i, 'Tax/GST'],
    [/\b(?:ifsc|a\/c\s*no|account\s*number|neft|imps|rtgs)\b/i, 'Bank details'],
    [/(?:₹|rs\.?\s*\d+|inr\s*\d+)/i, 'Currency amount'],
    [/\b(?:order\s*id|qty|quantity|discount|billed\s*to|cashier)\b/i, 'Billing item'],
  ];

  for (const [pattern, label] of generalPatterns) {
    if (pattern.test(text)) {
      generalSignals.push(label);
    }
  }

  const matchedSignals = [...strongSignals, ...generalSignals];

  if (strongSignals.length >= 1 && matchedSignals.length >= 2) {
    return {
      isInvalid: true,
      reason: `Detected non-identity document (${matchedSignals.slice(0, 3).join(', ')}).`,
      matchedSignals,
    };
  }

  if (generalSignals.length >= 3) {
    return {
      isInvalid: true,
      reason: `Detected billing/receipt document (${generalSignals.slice(0, 3).join(', ')}).`,
      matchedSignals,
    };
  }

  return { isInvalid: false, matchedSignals };
}

/**
 * Classifies an identity document using strict multi-indicator confidence scoring.
 * Rejects receipts/bills/UPI screenshots and never extracts personal data.
 */
export function classifyIdentityDocument(
  rawText: string,
  ocrConfidence?: number,
): DocumentClassificationResult {
  const text = rawText || '';
  const trimmed = text.trim();

  if (
    trimmed.length < 10 ||
    (ocrConfidence !== undefined && ocrConfidence < 25 && trimmed.length < 40)
  ) {
    return {
      detectedType: null,
      detectionStatus: 'UNREADABLE',
      confidence: 0,
      matchedIndicators: [],
      rejectionReason: 'Document text is too blurry, blank, or unreadable.',
    };
  }

  const invalidCheck = detectInvalidNonIdentityDocument(text);
  if (invalidCheck.isInvalid) {
    return {
      detectedType: null,
      detectionStatus: 'INVALID',
      confidence: 0,
      matchedIndicators: invalidCheck.matchedSignals,
      rejectionReason: invalidCheck.reason,
    };
  }

  const lower = text.toLowerCase();

  type Candidate = {
    type: DetectedDocumentType;
    score: number;
    indicators: string[];
    hasPrimaryAnchor: boolean;
  };

  const candidates: Candidate[] = [];

  // 1. Aadhaar Card
  {
    const indicators: string[] = [];
    let score = 0;
    let hasPrimaryAnchor = false;
    if (lower.includes('unique identification authority of india')) {
      score += 0.45;
      indicators.push('Unique Identification Authority of India');
      hasPrimaryAnchor = true;
    }
    if (/\buidai\b/i.test(text)) {
      score += 0.35;
      indicators.push('UIDAI');
      hasPrimaryAnchor = true;
    }
    if (/\baadhaar\b/i.test(text) || text.includes('आधार')) {
      score += 0.35;
      indicators.push('Aadhaar');
      hasPrimaryAnchor = true;
    }
    if (lower.includes('government of india') || text.includes('भारत सरकार')) {
      score += 0.2;
      indicators.push('Government of India');
    }
    if (
      /\b\d{4}\s?\d{4}\s?\d{4}\b/.test(text) ||
      /\b[X*]{4}\s?[X*]{4}\s?\d{4}\b/i.test(text)
    ) {
      score += 0.2;
      indicators.push('12-digit Aadhaar format');
    }
    candidates.push({ type: 'Aadhaar Card', score, indicators, hasPrimaryAnchor });
  }

  // 2. PAN Card
  {
    const indicators: string[] = [];
    let score = 0;
    let hasPrimaryAnchor = false;
    if (lower.includes('income tax department') || text.includes('आयकर विभाग')) {
      score += 0.45;
      indicators.push('Income Tax Department');
      hasPrimaryAnchor = true;
    }
    if (lower.includes('permanent account number')) {
      score += 0.45;
      indicators.push('Permanent Account Number');
      hasPrimaryAnchor = true;
    }
    if (lower.includes('govt. of india') || lower.includes('government of india')) {
      score += 0.15;
      indicators.push('Govt. of India');
    }
    if (/\b[A-Z]{5}\d{4}[A-Z]\b/.test(text)) {
      score += 0.25;
      indicators.push('PAN format');
    }
    candidates.push({ type: 'PAN Card', score, indicators, hasPrimaryAnchor });
  }

  // 3. Driving Licence
  {
    const indicators: string[] = [];
    let score = 0;
    let hasPrimaryAnchor = false;
    if (/driving\s*licen[cs]e/i.test(text)) {
      score += 0.45;
      indicators.push('Driving Licence');
      hasPrimaryAnchor = true;
    }
    if (
      lower.includes('transport department') ||
      lower.includes('motor vehicles') ||
      /\brto\b/i.test(text)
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
    candidates.push({ type: 'Driving Licence', score, indicators, hasPrimaryAnchor });
  }

  // 4. Passport
  {
    const indicators: string[] = [];
    let score = 0;
    let hasPrimaryAnchor = false;
    if (/\bpassport\b/i.test(text) || text.includes('पासपोर्ट')) {
      score += 0.4;
      indicators.push('Passport');
      hasPrimaryAnchor = true;
    }
    if (lower.includes('republic of india') || text.includes('भारत गणराज्य')) {
      score += 0.4;
      indicators.push('Republic of India');
    }
    if (/\bnationality\b/i.test(text) && /\bind\b/i.test(text)) {
      score += 0.2;
      indicators.push('Nationality IND');
    }
    if (/\bp<ind/i.test(text)) {
      score += 0.3;
      indicators.push('MRZ Passport header');
      hasPrimaryAnchor = true;
    }
    candidates.push({ type: 'Passport', score, indicators, hasPrimaryAnchor });
  }

  // 5. College ID Card
  {
    const indicators: string[] = [];
    let score = 0;
    let hasPrimaryAnchor = false;
    if (
      /(?:college|university|institute|vidyalaya|mahavidyalaya|polytechnic)/i.test(
        text,
      )
    ) {
      score += 0.35;
      indicators.push('Educational institution name');
    }
    if (
      /(?:student\s*identity\s*card|student\s*id\s*card|student\s*id|identity\s*card|id\s*card)/i.test(
        text,
      )
    ) {
      score += 0.4;
      indicators.push('Student Identity Card');
      hasPrimaryAnchor = true;
    }
    if (/(?:course|department|academic\s*year|roll\s*no|prn|semester|class)/i.test(text)) {
      score += 0.25;
      indicators.push('Academic details');
    }
    candidates.push({ type: 'College ID Card', score, indicators, hasPrimaryAnchor });
  }

  // 6. Voter ID Card (EPIC) — English, Hindi, and Marathi indicators
  {
    const indicators: string[] = [];
    let score = 0;
    let hasPrimaryAnchor = false;
    if (
      lower.includes('election commission of india') ||
      text.includes('भारत निर्वाचन आयोग')
    ) {
      score += 0.45;
      indicators.push('Election Commission of India');
      hasPrimaryAnchor = true;
    }
    if (
      lower.includes('elector photo identity card') ||
      text.includes('मतदाता पहचान पत्र') ||
      text.includes('मतदार ओळखपत्र')
    ) {
      score += 0.45;
      indicators.push('Elector Photo Identity Card');
      hasPrimaryAnchor = true;
    }
    if (/\bepic\b/i.test(text) || /\b[A-Z]{3}\d{7}\b/.test(text)) {
      score += 0.25;
      indicators.push('EPIC');
    }
    if (/\b(?:elector|voter|constituency|assembly)\b/i.test(text)) {
      score += 0.2;
      indicators.push('Electoral details');
    }
    candidates.push({
      type: 'Voter ID Card',
      score,
      indicators,
      hasPrimaryAnchor,
    });
  }

  // 7. Other known legitimate identity cards (Employee ID, Govt ID, University ID)
  let suggestedOtherName: string | undefined;
  if (
    (lower.includes('employee id') || lower.includes('staff identity')) &&
    (lower.includes('card') || lower.includes('department') || lower.includes('emp'))
  ) {
    suggestedOtherName = 'Employee ID Card';
  } else if (
    lower.includes('government identity card') ||
    lower.includes('govt. identity card')
  ) {
    suggestedOtherName = 'Government Identity Card';
  } else if (
    lower.includes('university identity card') ||
    lower.includes('university id card')
  ) {
    suggestedOtherName = 'University Identity Card';
  }

  candidates.sort((a, b) => b.score - a.score);
  const top = candidates[0];

  if (top && top.hasPrimaryAnchor && top.indicators.length >= 2 && top.score >= 0.65) {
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
      confidence: 0.75,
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
