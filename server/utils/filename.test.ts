import { describe, expect, it } from 'vitest';
import { buildDocumentDownloadFilename } from './filename';

describe('buildDocumentDownloadFilename', () => {
  it('generates clean filenames for profile photo and ID proofs', () => {
    expect(
      buildDocumentDownloadFilename({
        studentName: 'Pritish Navanath Jadhav',
        kind: 'PHOTO',
        idProofType: null,
        mimeType: 'image/jpeg',
        originalName: 'avatar.jpg',
      }),
    ).toBe('Pritish_Navanath_Jadhav_Profile_Photo.jpg');

    expect(
      buildDocumentDownloadFilename({
        studentName: 'Pritish Navanath Jadhav',
        kind: 'ID_FRONT',
        idProofType: 'Aadhaar Card',
        mimeType: 'image/jpeg',
        originalName: 'front.jpeg',
      }),
    ).toBe('Pritish_Navanath_Jadhav_Aadhaar_Front.jpg');

    expect(
      buildDocumentDownloadFilename({
        studentName: 'Pritish Navanath Jadhav',
        kind: 'ID_BACK',
        idProofType: 'Aadhaar Card',
        mimeType: 'image/jpeg',
        originalName: 'back.jpg',
      }),
    ).toBe('Pritish_Navanath_Jadhav_Aadhaar_Back.jpg');

    expect(
      buildDocumentDownloadFilename({
        studentName: 'Pritish Navanath Jadhav',
        kind: 'ID_FRONT',
        idProofType: 'PAN Card',
        mimeType: 'application/pdf',
        originalName: 'pan.pdf',
      }),
    ).toBe('Pritish_Navanath_Jadhav_PAN_Card.pdf');
  });
});
