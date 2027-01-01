import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OfflineDepositVerificationCard } from './OfflineDepositVerificationCard';

const apiFetchMock = vi.fn();

vi.mock('../services/apiClient', () => ({
  apiFetch: (...args: unknown[]) => apiFetchMock(...args),
}));

describe('OfflineDepositVerificationCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not render for NEW_ADMISSION bookings', () => {
    const { container } = render(
      <OfflineDepositVerificationCard
        bookingId="bk-new"
        admissionType="NEW_ADMISSION"
        depositVerificationStatus="NOT_APPLICABLE"
        onUpdated={vi.fn()}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders Deposit Already Paid and Deposit Not Paid options for OLD_ADMISSION without auto-selecting either', async () => {
    apiFetchMock.mockResolvedValue({
      success: true,
      message: 'Previous refundable deposit verified successfully.',
    });
    const onUpdated = vi.fn();

    render(
      <OfflineDepositVerificationCard
        bookingId="bk-old"
        admissionType="OLD_ADMISSION"
        depositVerificationStatus="PENDING"
        configuredDepositPaise={100000}
        onUpdated={onUpdated}
      />,
    );

    expect(
      screen.getByText('Admission Type: Old Admission'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Deposit Already Paid/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Deposit Not Paid/i }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /Deposit Already Paid/i }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Confirm Deposit Already Paid/i }),
    );

    await waitFor(() => {
      expect(apiFetchMock).toHaveBeenCalledWith(
        '/api/admin/ops/bookings/bk-old/verify-deposit',
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('"status":"VERIFIED"'),
        }),
      );
    });
    expect(onUpdated).toHaveBeenCalled();
  });

  it('supports ₹0 exemption with Inform Student and Confirm Seat modal', async () => {
    apiFetchMock.mockResolvedValue({
      success: true,
      message: 'Student has been notified successfully.',
    });
    const onUpdated = vi.fn();

    render(
      <OfflineDepositVerificationCard
        bookingId="bk-zero"
        bookingCode="SLB-2027-0009"
        studentName="Riya Kulkarni"
        studentRegId="SL-2027-0009"
        hallName="Hall 01"
        cabinNumber="05"
        planName="1 Month Plan"
        startDate="2027-01-01"
        endDate="2027-01-31"
        membershipAmountPaise={70000}
        admissionType="OLD_ADMISSION"
        depositVerificationStatus="PENDING"
        configuredDepositPaise={100000}
        onUpdated={onUpdated}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Deposit Not Paid/i }));
    const amountInput = screen.getByLabelText('Required Deposit Amount (₹)');
    fireEvent.change(amountInput, { target: { value: '0' } });

    expect(
      screen.getByText(
        'Refundable deposit exempted. No additional deposit payment is required.',
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Inform Student/i }));
    await waitFor(() => {
      expect(apiFetchMock).toHaveBeenCalledWith(
        '/api/admin/ops/bookings/bk-zero/verify-deposit',
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('"status":"EXEMPTED","amountPaise":0'),
        }),
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /^Confirm Seat$/i }));
    expect(
      await screen.findByText(
        /The refundable deposit has been set to ₹0\. Do you want to confirm the seat without collecting a refundable deposit\?/i,
      ),
    ).toBeInTheDocument();

    const confirmButtons = screen.getAllByRole('button', {
      name: /^Confirm Seat$/i,
    });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(apiFetchMock).toHaveBeenCalledWith(
        '/api/admin/ops/bookings/bk-zero/confirm-seat',
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('"amountPaise":0'),
        }),
      );
    });
  });

  it('supports custom ₹500 deposit amount and Confirm Seat modal with pending warning', async () => {
    apiFetchMock.mockResolvedValue({
      success: true,
      message: 'Seat confirmed!',
    });

    render(
      <OfflineDepositVerificationCard
        bookingId="bk-500"
        bookingCode="SLB-2027-0010"
        studentName="Aarav Kulkarni"
        admissionType="OLD_ADMISSION"
        depositVerificationStatus="PENDING"
        configuredDepositPaise={100000}
        onUpdated={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Deposit Not Paid/i }));
    fireEvent.change(screen.getByLabelText('Required Deposit Amount (₹)'), {
      target: { value: '500' },
    });

    expect(
      screen.getByText(
        'The seat can be confirmed while the refundable deposit remains pending.',
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Confirm Seat$/i }));
    expect(
      await screen.findByText(
        /The student's refundable deposit is still unpaid\. Do you want to confirm the seat and allow the student to pay the deposit later\?/i,
      ),
    ).toBeInTheDocument();

    const confirmButtons = screen.getAllByRole('button', {
      name: /^Confirm Seat$/i,
    });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(apiFetchMock).toHaveBeenCalledWith(
        '/api/admin/ops/bookings/bk-500/confirm-seat',
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('"amountPaise":50000'),
        }),
      );
    });
  });

  it('supports Deposit Not Required option setting ₹0 exemption and Confirm Seat', async () => {
    apiFetchMock.mockResolvedValue({
      success: true,
      message: 'Seat confirmed!',
    });

    render(
      <OfflineDepositVerificationCard
        bookingId="bk-exempt"
        bookingCode="SLB-2027-0011"
        studentName="Neha Joshi"
        admissionType="OLD_ADMISSION"
        depositVerificationStatus="PENDING"
        configuredDepositPaise={100000}
        onUpdated={vi.fn()}
      />,
    );

    fireEvent.click(
      screen.getByRole('button', { name: /Deposit Not Required/i }),
    );
    expect(
      screen.getByText(/Required Refundable Deposit:/i),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /Save Deposit Not Required/i }),
    );
    await waitFor(() => {
      expect(apiFetchMock).toHaveBeenCalledWith(
        '/api/admin/ops/bookings/bk-exempt/verify-deposit',
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('"status":"EXEMPTED","amountPaise":0'),
        }),
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /^Confirm Seat$/i }));
    const confirmButtons = screen.getAllByRole('button', {
      name: /^Confirm Seat$/i,
    });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(apiFetchMock).toHaveBeenCalledWith(
        '/api/admin/ops/bookings/bk-exempt/confirm-seat',
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('"amountPaise":0,"decision":"EXEMPTED"'),
        }),
      );
    });
  });
});
