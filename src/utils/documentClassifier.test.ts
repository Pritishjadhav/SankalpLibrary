import { describe, expect, it } from 'vitest';
import {
  analyzeDocumentText,
  classifyIdentityDocument,
  stripSensitiveDocumentNumbers,
} from './documentClassifier';

describe('documentClassifier', () => {
  it('strips sensitive Aadhaar, PAN, DL, and Passport numbers', () => {
    const raw =
      'Aadhaar 1234 5678 9012 Masked XXXX XXXX 9012 PAN ABCDE1234F DL MH1420201234567 Passport Z1234567';
    const cleaned = stripSensitiveDocumentNumbers(raw);
    expect(cleaned).not.toContain('1234 5678 9012');
    expect(cleaned).not.toContain('ABCDE1234F');
    expect(cleaned).not.toContain('MH1420201234567');
    expect(cleaned).not.toContain('Z1234567');
  });

  it('classifies Aadhaar Card and extracts non-sensitive fields without inventing DOB from YOB', () => {
    const sample = `
      Unique Identification Authority of India
      Government of India
      Aadhaar
      Aarav Rajesh Kulkarni
      Year of Birth: 2004
      Male
      Address: Near Post Office, Wada Road, Taluka: Khed, District: Pune, Maharashtra - 410505
      1234 5678 9012
    `;
    const result = analyzeDocumentText(sample);
    expect(result.detectionStatus).toBe('DETECTED');
    expect(result.detectedType).toBe('Aadhaar Card');
    expect(result.fields.fullName).toBe('Aarav Rajesh Kulkarni');
    expect(result.fields.yearOfBirth).toBe('2004');
    expect(result.fields.dateOfBirth).toBeUndefined();
    expect(result.fields.gender).toBe('Male');
    expect(result.fields.taluka).toBe('Khed');
    expect(result.fields.district).toBe('Pune');
    expect(result.fields.state).toBe('Maharashtra');
    expect(result.fields.pinCode).toBe('410505');
  });

  it('classifies PAN Card and extracts name and full DOB', () => {
    const sample = `
      INCOME TAX DEPARTMENT
      GOVT. OF INDIA
      Permanent Account Number
      PRIYA SANJAY DESHMUKH
      Date of Birth: 15/08/2003
      ABCDE1234F
    `;
    const result = analyzeDocumentText(sample);
    expect(result.detectionStatus).toBe('DETECTED');
    expect(result.detectedType).toBe('PAN Card');
    expect(result.fields.fullName).toBe('PRIYA SANJAY DESHMUKH');
    expect(result.fields.dateOfBirth).toBe('2003-08-15');
    expect(result.fields.dateOfBirthDisplay).toBe('15/08/2003');
  });

  it('classifies Driving Licence and Passport accurately', () => {
    const dl = classifyIdentityDocument(`
      Driving Licence
      Transport Department Maharashtra State
      Union of India
      MH14 20210012345
    `);
    expect(dl.detectionStatus).toBe('DETECTED');
    expect(dl.detectedType).toBe('Driving Licence');

    const passport = classifyIdentityDocument(`
      Republic of India
      Passport
      Nationality: IND
      P<INDKULKARNI<<ROHAN<<<<<<<<<<<<<<<<<<<<<<<
    `);
    expect(passport.detectionStatus).toBe('DETECTED');
    expect(passport.detectedType).toBe('Passport');
  });

  it('classifies College ID Card and extracts institution and course', () => {
    const sample = `
      Hutatma Rajguru Mahavidyalaya, Rajgurunagar
      Student Identity Card
      Name: Snehal Vijay Patil
      Course: B.Sc. Computer Science
      Academic Year: 2025-2026
    `;
    const result = analyzeDocumentText(sample);
    expect(result.detectionStatus).toBe('DETECTED');
    expect(result.detectedType).toBe('College ID Card');
    expect(result.fields.fullName).toBe('Snehal Vijay Patil');
    expect(result.fields.institutionName).toContain('Hutatma Rajguru Mahavidyalaya');
    expect(result.fields.courseName).toBe('B.Sc. Computer Science');
  });

  it('classifies Voter ID under Other with suggested Identity Proof Name', () => {
    const sample = `
      Election Commission of India
      Elector Photo Identity Card
      Name: Omkar Prakash Shinde
    `;
    const result = analyzeDocumentText(sample);
    expect(result.detectionStatus).toBe('DETECTED');
    expect(result.detectedType).toBe('Other');
    expect(result.fields.idProofName).toBe('Voter ID Card');
  });

  it('does not guess document type from a single weak keyword', () => {
    const weak = classifyIdentityDocument('Government of India sample text only');
    expect(weak.detectionStatus).toBe('UNCERTAIN');
    expect(weak.detectedType).toBeNull();
  });

  it('rejects UPI payment screenshots even with 12-digit UTR numbers (never Aadhaar)', () => {
    const upiReceipt = `
      PhonePe
      Payment Successful
      Paid To: Sankalp Abhyasika
      UTR: 1234 5678 9012
      Transaction ID: T2701021420123456
      ₹700
    `;
    const result = analyzeDocumentText(upiReceipt);
    expect(result.detectionStatus).toBe('INVALID');
    expect(result.detectedType).toBeNull();
    expect(result.fields).toEqual({});
  });

  it('rejects tax invoices and shopping bills even if Government of India appears', () => {
    const invoice = `
      Tax Invoice
      Government of India GSTIN: 27ABCDE1234F1Z5
      Invoice No: INV-2027-001
      Subtotal: Rs. 1000
      CGST 9% SGST 9%
      Grand Total: ₹1180
    `;
    const result = analyzeDocumentText(invoice);
    expect(result.detectionStatus).toBe('INVALID');
    expect(result.detectedType).toBeNull();
  });

  it('rejects college fee receipts and does not classify them as College ID Cards', () => {
    const feeReceipt = `
      Hutatma Rajguru Mahavidyalaya
      College Fee Receipt
      Student Name: Aarav Kulkarni
      Receipt No: REC-8841
      Tuition Fee: ₹5,000
      Amount Paid: ₹5,000
      Academic Year: 2026-27
    `;
    const result = analyzeDocumentText(feeReceipt);
    expect(result.detectionStatus).toBe('INVALID');
    expect(result.detectedType).toBeNull();
  });

  it('marks blank or very low-confidence scans as UNREADABLE', () => {
    expect(analyzeDocumentText('   ').detectionStatus).toBe('UNREADABLE');
    expect(analyzeDocumentText('blurry text', 15).detectionStatus).toBe(
      'UNREADABLE',
    );
  });

  it('never classifies as Aadhaar solely from Government of India + name + 12 digits', () => {
    const partial = `
      Government of India
      Rohan Kulkarni
      1234 5678 9012
    `;
    const result = classifyIdentityDocument(partial);
    expect(result.detectedType).not.toBe('Aadhaar Card');
    expect(result.detectionStatus).toBe('UNCERTAIN');
  });
});
