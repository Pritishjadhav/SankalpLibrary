import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminPaymentApprovalsPage from './AdminPaymentApprovalsPage';

const apiFetchMock = vi.fn();

vi.mock('../../services/apiClient', () => ({
  apiFetch: (...args: unknown[]) => apiFetchMock(...args),
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'admin-1',
      fullName: 'Mayur Ghumatkar',
      email: 'sankalpabhyasika25@gmail.com',
      role: 'ADMIN',
      isPrimaryAdmin: true,
      createdAt: '2026-12-01T00:00:00.000Z',
      photoUrl: null,
      profileSummary: null,
    },
    loading: false,
    refreshUser: vi.fn(),
    logout: vi.fn(),
  }),
}));

vi.mock('../../context/NotificationContext', () => ({
  useNotifications: () => ({
    notifications: [],
    unreadCount: 0,
    loading: false,
    refreshNotifications: vi.fn(),
    markAsRead: vi.fn(),
    markAllAsRead: vi.fn(),
  }),
}));

describe('AdminPaymentApprovalsPage Delete Payment', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('displays Delete Payment button and requires additional confirmation for approved payments with active membership', async () => {
    apiFetchMock.mockImplementation((url: string, opts?: { method?: string }) => {
      if (url === '/api/admin/ops/halls') {
        return Promise.resolve({ success: true, halls: [] });
      }
      if (url.startsWith('/api/admin/ops/payment-approvals')) {
        return Promise.resolve({
          success: true,
          summary: {
            totalRequests: 1,
            pendingApprovals: 0,
            approvedPayments: 1,
            rejectedPayments: 0,
            cashRequests: 0,
            upiRequests: 1,
          },
          payments: [
            {
              id: 'pay-1',
              amountPaise: 170000,
              method: 'UPI_QR',
              status: 'VERIFIED',
              transactionRef: '432910928371',
              cashReceiptNo: null,
              createdAt: '2026-12-30T10:00:00.000Z',
              user: {
                id: 'stu-1',
                fullName: 'Aarav Kulkarni',
                studentRegId: 'SL-2026-0001',
                photoUrl: null,
              },
              booking: {
                id: 'bk-1',
                bookingCode: 'SLB-2026-0001',
                bookingStatus: 'CONFIRMED',
                hall: {
                  id: 'h1',
                  code: 'HALL-01',
                  name: 'Hall 01 — Combined Study Hall',
                },
                seat: { seatNumber: '05' },
                membership: {
                  id: 'mem-1',
                  status: 'ACTIVE',
                  endDate: '2027-01-31T00:00:00.000Z',
                },
              },
            },
          ],
        });
      }
      if (url === '/api/admin/ops/payments/pay-1' && opts?.method === 'DELETE') {
        return Promise.resolve({
          success: true,
          message:
            'Approved payment record voided and archived. Dashboard statistics updated.',
        });
      }
      return Promise.resolve({ success: true });
    });

    render(
      <MemoryRouter>
        <AdminPaymentApprovalsPage />
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole('link', { name: /View Details/i }),
    ).toBeInTheDocument();
    const deleteBtn = screen.getByRole('button', { name: /Delete Payment/i });
    fireEvent.click(deleteBtn);

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(
      screen.getByText(
        /Are you sure you want to delete this payment record\? This action will update the payment history and dashboard statistics\./i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/linked to an active booking or membership/i),
    ).toBeInTheDocument();

    const confirmBtn = screen.getByRole('button', { name: /Confirm Delete/i });
    expect(confirmBtn).toBeDisabled();

    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);
    expect(confirmBtn).not.toBeDisabled();

    fireEvent.click(confirmBtn);
    await waitFor(() => {
      expect(apiFetchMock).toHaveBeenCalledWith(
        '/api/admin/ops/payments/pay-1',
        expect.objectContaining({ method: 'DELETE' }),
      );
    });
  });
});
