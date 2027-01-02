import { describe, expect, it } from 'vitest';
import { classifyIdentityDocument } from './documentClassifier';

describe('documentClassifier', () => {
  it('detects Aadhaar Card (including masked Aadhaar) without extracting personal fields', () => {
    const sample = `
      Unique Identification Authority of India
      Government of India
      Aadhaar
      XXXX XXXX 9012
    `;
    const result = classifyIdentityDocument(sample);
    expect(result.detectionStatus).toBe('DETECTED');
    expect(result.detectedType).toBe('Aadhaar Card');
  });

  it('detects PAN Card', () => {
    const sample = `
      INCOME TAX DEPARTMENT
      GOVT. OF INDIA
      Permanent Account Number
      ABCDE1234F
    `;
    const result = classifyIdentityDocument(sample);
    expect(result.detectionStatus).toBe('DETECTED');
    expect(result.detectedType).toBe('PAN Card');
  });

  it('detects Driving Licence and Passport', () => {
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

  it('detects College ID Card', () => {
    const sample = `
      Hutatma Rajguru Mahavidyalaya, Rajgurunagar
      Student Identity Card
      Academic Year: 2025-2026
    `;
    const result = classifyIdentityDocument(sample);
    expect(result.detectionStatus).toBe('DETECTED');
    expect(result.detectedType).toBe('College ID Card');
  });

  it('detects Voter ID Card in English, Hindi, and Marathi', () => {
    const enSample = `
      Election Commission of India
      Elector Photo Identity Card
      EPIC ABC1234567
    `;
    const enResult = classifyIdentityDocument(enSample);
    expect(enResult.detectionStatus).toBe('DETECTED');
    expect(enResult.detectedType).toBe('Voter ID Card');

    const hiMrSample = `
      भारत निर्वाचन आयोग
      मतदार ओळखपत्र
      EPIC XYZ7654321
    `;
    const hiMrResult = classifyIdentityDocument(hiMrSample);
    expect(hiMrResult.detectionStatus).toBe('DETECTED');
    expect(hiMrResult.detectedType).toBe('Voter ID Card');
  });

  it('rejects UPI payment screenshots, tax invoices, and college fee receipts as INVALID', () => {
    const upiReceipt = `
      PhonePe
      Payment Successful
      Paid To: Sankalp Abhyasika
      UTR: 1234 5678 9012
      Transaction ID: T2701021420123456
      ₹700
    `;
    expect(classifyIdentityDocument(upiReceipt).detectionStatus).toBe('INVALID');

    const invoice = `
      Tax Invoice
      Government of India GSTIN: 27ABCDE1234F1Z5
      Invoice No: INV-2027-001
      Subtotal: Rs. 1000
      CGST 9% SGST 9%
      Grand Total: ₹1180
    `;
    expect(classifyIdentityDocument(invoice).detectionStatus).toBe('INVALID');

    const feeReceipt = `
      Hutatma Rajguru Mahavidyalaya
      College Fee Receipt
      Receipt No: REC-8841
      Tuition Fee: ₹5,000
      Amount Paid: ₹5,000
      Academic Year: 2026-27
    `;
    expect(classifyIdentityDocument(feeReceipt).detectionStatus).toBe('INVALID');
  });

  it('marks blank or very low-confidence scans as UNREADABLE and never defaults to Aadhaar', () => {
    expect(classifyIdentityDocument('   ').detectionStatus).toBe('UNREADABLE');
    expect(classifyIdentityDocument('blurry text', 15).detectionStatus).toBe(
      'UNREADABLE',
    );
    const partial = classifyIdentityDocument(`
      Government of India
      Rohan Kulkarni
      1234 5678 9012
    `);
    expect(partial.detectedType).not.toBe('Aadhaar Card');
    expect(partial.detectionStatus).toBe('UNCERTAIN');
  });
});
