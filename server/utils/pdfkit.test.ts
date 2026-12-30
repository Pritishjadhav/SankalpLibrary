import { describe, expect, it } from 'vitest';
import { PDFDocument } from './pdfkit';

describe('Workers-compatible PDFKit standalone', () => {
  it('generates a valid PDF buffer without external AFM font reads', async () => {
    const buffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 32 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      doc
        .font('Helvetica-Bold')
        .fontSize(14)
        .text('Sankalp Abhyasika PDF Verification');
      doc.end();
    });

    expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(buffer.length).toBeGreaterThan(500);
  });
});
