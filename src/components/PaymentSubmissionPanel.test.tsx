import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PaymentSubmissionPanel } from './PaymentSubmissionPanel';

const apiFetchMock = vi.fn().mockResolvedValue({
  success: true,
  message: 'Payment proof submitted.',
});

vi.mock('../services/apiClient', () => ({
  apiFetch: (...args: unknown[]) => apiFetchMock(...args),
}));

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

  it('allows submitting UPI payment proof with an empty optional UTR number', async () => {
    const createObjectUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:mock-preview');
    const revokeObjectUrlSpy = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {});
    const onSuccess = vi.fn();
    const { container } = render(
      <PaymentSubmissionPanel
        bookingId="bk-3"
        bookingCode="SB-2027-0003"
        totalPayablePaise={70000}
        breakdown={{
          baseFeePaise: 70000,
          depositPaise: 0,
        }}
        upiId="sankalp@upi"
        recipientName="Sankalp Abhyasika"
        qrUrl="https://example.com/qr.png"
        onSuccess={onSuccess}
      />,
    );

    expect(
      screen.getByText('UTR / Transaction Reference Number (Optional)'),
    ).toBeInTheDocument();
    const utrInput = screen.getByPlaceholderText(
      'Enter UTR number, if available.',
    );
    expect(utrInput).not.toBeRequired();

    const fileInput = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const file = new File(['png-bytes'], 'receipt.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    const submitBtn = screen.getByRole('button', {
      name: /Submit for Verification/i,
    });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(apiFetchMock).toHaveBeenCalledWith(
        '/api/booking/bk-3/payment-proof',
        expect.objectContaining({ method: 'POST' }),
      );
    });
    expect(onSuccess).toHaveBeenCalled();
    createObjectUrlSpy.mockRestore();
    revokeObjectUrlSpy.mockRestore();
  });

  it('displays Upload Receipt and Take Photo options for Cash Payment and opens camera capture modal', async () => {
    render(
      <PaymentSubmissionPanel
        bookingId="bk-cash"
        bookingCode="SB-2027-0004"
        totalPayablePaise={70000}
        breakdown={{
          baseFeePaise: 70000,
          depositPaise: 0,
        }}
        upiId="sankalp@upi"
        recipientName="Sankalp Abhyasika"
        qrUrl={null}
        onSuccess={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Cash Payment/i }));

    expect(screen.getByText('Upload Receipt')).toBeInTheDocument();
    const takePhotoBtn = screen.getByRole('button', { name: /Take Photo/i });
    expect(takePhotoBtn).toBeInTheDocument();

    fireEvent.click(takePhotoBtn);
    expect(
      await screen.findByText('Take Photo of Cash Receipt'),
    ).toBeInTheDocument();
  });

  it('automatically scrolls to UPI payment section on open without re-scrolling during UTR entry', () => {
    const scrollIntoViewMock = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoViewMock;

    render(
      <PaymentSubmissionPanel
        bookingId="bk-scroll-1"
        bookingCode="SB-2027-0009"
        totalPayablePaise={70000}
        breakdown={{ baseFeePaise: 70000, depositPaise: 0 }}
        upiId="sankalp@upi"
        recipientName="Sankalp Abhyasika"
        qrUrl="/api/booking/qr"
        onSuccess={vi.fn()}
      />,
    );

    const utrInput = screen.getByPlaceholderText(/Enter UTR number/i);
    fireEvent.change(utrInput, { target: { value: '123456789012' } });
    expect(scrollIntoViewMock.mock.calls.length).toBeLessThanOrEqual(1);
  });
});
