import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PaymentSubmissionPanel } from './PaymentSubmissionPanel';

describe('PaymentSubmissionPanel UPI Checkout', () => {
  it('displays Total Payable Amount prominently above the QR code with breakdown table', () => {
    render(
      <PaymentSubmissionPanel
        bookingId="bk-1"
        bookingCode="SB-2027-0001"
        totalPayablePaise={172333}
        breakdown={{
          baseFeePaise: 70000,
          extraDays: 1,
          extraDayRatePaise: 2333,
          extraChargesPaise: 2333,
          depositPaise: 100000,
        }}
        upiId="sankalp@upi"
        recipientName="Sankalp Abhyasika"
        qrUrl="https://example.com/qr.png"
        onSuccess={vi.fn()}
      />,
    );

    expect(screen.getByText(/UPI Payment Checkout/i)).toBeInTheDocument();
    expect(screen.getByText('Total Payable Amount')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Scan the QR code or download it to pay the exact amount using any UPI application.',
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByText('₹1,723.33').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('₹700.00')).toBeInTheDocument();
    expect(screen.getByText('Extra Days (1 × ₹23.33)')).toBeInTheDocument();
    expect(screen.getByText('₹23.33')).toBeInTheDocument();
    expect(screen.getByText('₹1,000.00')).toBeInTheDocument();

    const qrImg = screen.getByAltText('Sankalp Abhyasika UPI QR Code');
    expect(qrImg).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Download QR Code/i }),
    ).toBeInTheDocument();
  });

  it('hides refundable deposit and shows verification notice for OLD_ADMISSION', () => {
    render(
      <PaymentSubmissionPanel
        bookingId="bk-2"
        bookingCode="SB-2027-0002"
        totalPayablePaise={70000}
        breakdown={{
          baseFeePaise: 70000,
          extraDays: 0,
          extraDayRatePaise: 2333,
          extraChargesPaise: 0,
          depositPaise: 0,
          admissionType: 'OLD_ADMISSION',
          depositVerificationStatus: 'PENDING',
        }}
        upiId="sankalp@upi"
        recipientName="Sankalp Abhyasika"
        qrUrl="https://example.com/qr.png"
        onSuccess={vi.fn()}
      />,
    );

    expect(
      screen.getByText(
        /Admission Type: Old Admission — Refundable deposit already paid \(subject to admin verification\)\./i,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('Refundable Deposit')).not.toBeInTheDocument();
    expect(screen.getAllByText('₹700.00').length).toBeGreaterThanOrEqual(2);
  });
});
