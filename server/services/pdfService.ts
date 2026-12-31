import fs from 'node:fs/promises';
import path from 'node:path';
import QRCode from 'qrcode';
import { prisma } from '../db/prisma';
import { PDFDocument } from '../utils/pdfkit';
import { getWorkerAssets } from '../utils/workerAssets';
import { readPrivateObjectBuffer } from './storageService';

function formatInr(paise: number): string {
  return `INR ${(paise / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDateIn(d: Date): string {
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

async function loadLogoBuffer(): Promise<Buffer | null> {
  try {
    const assets = getWorkerAssets();
    if (assets) {
      const res = await assets.fetch(
        'https://assets.local/images/sankalp-logo-optimized.png',
      );
      if (res.ok) {
        return Buffer.from(await res.arrayBuffer());
      }
    }
    const logoPath = path.resolve(
      process.cwd(),
      'public/images/sankalp-logo-optimized.png',
    );
    return await fs.readFile(logoPath);
  } catch {
    return null;
  }
}

export async function generateBookingTicketPdfBuffer(
  bookingId: string,
): Promise<{ buffer: Buffer; filename: string }> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      student: {
        select: {
          fullName: true,
          studentRegId: true,
          studentProfile: { select: { fullName: true } },
          documents: { where: { kind: 'PHOTO' } },
        },
      },
      hall: true,
      seat: true,
      timeSlot: true,
      plan: true,
      ticket: true,
    },
  });

  if (!booking || booking.bookingStatus !== 'CONFIRMED' || !booking.ticket) {
    throw new Error('Confirmed booking ticket not found.');
  }

  const [logoBuf, qrPngBuf, photoBuf] = await Promise.all([
    loadLogoBuffer(),
    QRCode.toBuffer(booking.ticket.qrPayload, {
      width: 140,
      margin: 1,
      color: { dark: '#29384C', light: '#FFFFFF' },
    }),
    booking.student.documents[0]
      ? readPrivateObjectBuffer(booking.student.documents[0].storageKey).catch(
          () => null,
        )
      : Promise.resolve(null),
  ]);

  const doc = new PDFDocument({
    size: 'A4',
    margin: 40,
    info: {
      Title: `Booking Ticket ${booking.bookingCode}`,
      Author: 'Sankalp Library',
    },
  });

  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));

  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  // Outer card border (white / soft blue / subtle gold)
  doc.rect(36, 36, 523, 520).fillAndStroke('#FFFFFF', '#E3EAF2');
  doc.rect(36, 36, 523, 86).fill('#F4F8FF');
  doc.moveTo(36, 122).lineTo(559, 122).strokeColor('#D8C5A5').lineWidth(1.5).stroke();

  if (logoBuf) {
    try {
      doc.image(logoBuf, 52, 50, { width: 56, height: 56 });
    } catch {
      // ignore invalid image
    }
  }

  doc
    .fillColor('#29384C')
    .font('Helvetica-Bold')
    .fontSize(18)
    .text('SANKALP LIBRARY', 122, 54);
  doc
    .fillColor('#477BC4')
    .font('Helvetica-Bold')
    .fontSize(11)
    .text('BOOKING CONFIRMED', 122, 78);
  doc
    .fillColor('#64748B')
    .font('Helvetica')
    .fontSize(9)
    .text(`Ticket No: ${booking.ticket.ticketNumber}`, 122, 95);

  // Student photo on top-right of header
  if (photoBuf) {
    try {
      doc.image(photoBuf, 488, 50, { fit: [56, 56] });
    } catch {
      // ignore if unsupported format like WebP for pdfkit
    }
  }

  const studentName =
    booking.student.studentProfile?.fullName || booking.student.fullName;

  // Details grid
  let y = 144;
  const rows: Array<[string, string, string, string]> = [
    [
      'Booking ID',
      booking.bookingCode,
      'Student ID',
      booking.student.studentRegId || '—',
    ],
    ['Student Name', studentName, 'Study Hall', booking.hall.name],
    [
      'Seat / Cabin',
      booking.seat.seatNumber,
      'Time Slot',
      `${booking.timeSlot.name} (${booking.timeSlot.startTime}–${booking.timeSlot.endTime})`,
    ],
    [
      'Membership Plan',
      booking.plan.name,
      'Confirmation Date',
      booking.confirmedAt ? formatDateIn(booking.confirmedAt) : '—',
    ],
    [
      'Start Date',
      formatDateIn(booking.startDate),
      'Expiry Date',
      formatDateIn(booking.endDate),
    ],
    [
      'Total Amount Paid',
      formatInr(booking.paidPaise),
      'Payment Status',
      'VERIFIED',
    ],
  ];

  for (const [l1, v1, l2, v2] of rows) {
    doc.fillColor('#64748B').font('Helvetica').fontSize(8.5).text(l1, 56, y);
    doc
      .fillColor('#29384C')
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .text(v1, 56, y + 12, { width: 215 });

    doc.fillColor('#64748B').font('Helvetica').fontSize(8.5).text(l2, 295, y);
    doc
      .fillColor('#29384C')
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .text(v2, 295, y + 12, { width: 215 });

    y += 42;
    doc.moveTo(56, y - 8).lineTo(539, y - 8).strokeColor('#E3EAF2').lineWidth(0.75).stroke();
  }

  // QR Verification + Address Footer
  doc.image(qrPngBuf, 56, 405, { width: 96, height: 96 });
  doc
    .fillColor('#29384C')
    .font('Helvetica-Bold')
    .fontSize(10)
    .text('Authorized Digital Verification', 170, 412);
  doc
    .fillColor('#64748B')
    .font('Helvetica')
    .fontSize(8.5)
    .text(
      `Verification Reference: ${booking.ticket.ticketNumber} (${booking.bookingCode})`,
      170,
      428,
    );
  doc
    .fillColor('#29384C')
    .font('Helvetica-Bold')
    .fontSize(9)
    .text('Sankalp Library, Rajgurunagar', 170, 452);
  doc
    .fillColor('#64748B')
    .font('Helvetica')
    .fontSize(8.5)
    .text(
      'Vision Academy, Opposite K.T.E.S. School, Post Office Road, Wada Road, Rajgurunagar - 410505, Maharashtra',
      170,
      466,
      { width: 360 },
    )
    .text('Contact: +91 7755999944 | Email: sankalpabhyasika25@gmail.com', 170, 492);

  doc.end();
  const buffer = await done;
  return {
    buffer,
    filename: `Sankalp_Library_Ticket_${booking.bookingCode}.pdf`,
  };
}

export async function generatePaymentReceiptPdfBuffer(
  paymentId: string,
): Promise<{ buffer: Buffer; filename: string }> {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: {
      booking: {
        include: {
          hall: true,
          seat: true,
          timeSlot: true,
          plan: true,
        },
      },
      user: {
        select: {
          fullName: true,
          email: true,
          studentRegId: true,
          studentProfile: { select: { fullName: true } },
        },
      },
    },
  });

  if (!payment || payment.status !== 'VERIFIED') {
    throw new Error('Verified payment receipt not found.');
  }

  const logoBuf = await loadLogoBuffer();
  const doc = new PDFDocument({
    size: 'A4',
    margin: 40,
    info: {
      Title: `Payment Receipt ${payment.receiptNumber || payment.id}`,
      Author: 'Sankalp Library',
    },
  });

  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  doc.rect(36, 36, 523, 470).fillAndStroke('#FFFFFF', '#E3EAF2');
  doc.rect(36, 36, 523, 82).fill('#F4F8FF');

  if (logoBuf) {
    try {
      doc.image(logoBuf, 52, 48, { width: 52, height: 52 });
    } catch {
      // ignore
    }
  }

  doc
    .fillColor('#29384C')
    .font('Helvetica-Bold')
    .fontSize(17)
    .text('SANKALP LIBRARY', 118, 52);
  doc
    .fillColor('#477BC4')
    .font('Helvetica-Bold')
    .fontSize(11)
    .text('OFFICIAL PAYMENT RECEIPT', 118, 74);
  doc
    .fillColor('#64748B')
    .font('Helvetica')
    .fontSize(9)
    .text(
      `Receipt No: ${payment.receiptNumber || '—'}  |  Booking ID: ${payment.booking.bookingCode}`,
      118,
      92,
    );

  const studentName =
    payment.user.studentProfile?.fullName || payment.user.fullName;

  let y = 138;
  const metaRows: Array<[string, string]> = [
    ['Student Name', `${studentName} (${payment.user.studentRegId || '—'})`],
    ['Study Hall & Seat', `${payment.booking.hall.name} — Seat ${payment.booking.seat.seatNumber}`],
    ['Membership Plan', `${payment.booking.plan.name} (${formatDateIn(payment.booking.startDate)} to ${formatDateIn(payment.booking.endDate)})`],
    ['Admission Type', payment.booking.admissionType === 'OLD_ADMISSION' ? 'Old Admission' : 'New Admission'],
    ['Payment Method & Ref', `${payment.method} — ${payment.transactionRef || 'N/A'}`],
    ['Payment Date', formatDateIn(payment.paymentDate)],
  ];

  for (const [k, v] of metaRows) {
    doc.fillColor('#64748B').font('Helvetica').fontSize(9).text(k, 56, y);
    doc.fillColor('#29384C').font('Helvetica-Bold').fontSize(9.5).text(v, 210, y);
    y += 24;
  }

  y += 10;
  doc.moveTo(56, y).lineTo(539, y).strokeColor('#E3EAF2').lineWidth(1).stroke();
  y += 16;

  const feeRows: Array<[string, string, boolean?]> = [
    ['Base Membership Fee', formatInr(payment.booking.baseFeePaise)],
    ...(payment.booking.extraChargesPaise > 0
      ? ([
          [
            'Extra Days Charge',
            formatInr(payment.booking.extraChargesPaise),
          ],
        ] as Array<[string, string, boolean?]>)
      : []),
    [
      'Security Deposit',
      payment.booking.admissionType === 'OLD_ADMISSION' &&
      payment.booking.depositPaise === 0
        ? 'Already Paid (Verified Offline)'
        : formatInr(payment.booking.depositPaise),
    ],
    ['Discount Applied', `- ${formatInr(payment.booking.discountPaise)}`],
    ['Total Amount Paid', formatInr(payment.amountPaise), true],
  ];

  for (const [label, amount, bold] of feeRows) {
    doc
      .fillColor(bold ? '#29384C' : '#64748B')
      .font(bold ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(bold ? 11.5 : 10)
      .text(label, 56, y);
    doc
      .fillColor(bold ? '#477BC4' : '#29384C')
      .font(bold ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(bold ? 11.5 : 10)
      .text(amount, 380, y, { width: 155, align: 'right' });
    y += bold ? 28 : 22;
  }

  doc
    .fillColor('#64748B')
    .font('Helvetica')
    .fontSize(8.5)
    .text(
      'Sankalp Library · Vision Academy, Opposite K.T.E.S. School, Post Office Road, Wada Road, Rajgurunagar - 410505 | +91 7755999944',
      56,
      472,
      { width: 480 },
    );

  doc.end();
  const buffer = await done;
  return {
    buffer,
    filename: `Sankalp_Library_Receipt_${payment.receiptNumber || payment.booking.bookingCode}.pdf`,
  };
}
