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
    expect(
      screen.queryByRole('button', { name: /Confirm Deposit Already Paid/i }),
    ).not.toBeInTheDocument();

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
});
