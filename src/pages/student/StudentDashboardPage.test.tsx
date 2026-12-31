import '@testing-library/jest-dom/vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import StudentDashboardPage from './StudentDashboardPage';

const apiFetchMock = vi.fn();

vi.mock('../../services/apiClient', () => ({
  apiFetch: (...args: unknown[]) => apiFetchMock(...args),
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'stu-1',
      studentRegId: 'SL-2026-0001',
      fullName: 'Aarav Kulkarni',
      email: 'aarav@example.com',
      role: 'STUDENT',
      createdAt: '2026-12-01T00:00:00.000Z',
      photoUrl: null,
      profileSummary: {
        completionPercentage: 100,
        isComplete: true,
        preparingFor: 'UPSC',
        highestEducation: 'B.Tech',
        mobileNumber: '9876543210',
      },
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

describe('StudentDashboardPage membership state after cancellation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('hides cancelled membership details and displays No Active Membership empty state', async () => {
    apiFetchMock.mockImplementation((url: string) => {
      if (url === '/api/booking/my-membership') {
        return Promise.resolve({
          success: true,
          serverNow: '2026-12-31T08:00:00.000Z',
          activeMembership: null,
          memberships: [
            {
              id: 'mem-cancelled',
              startDate: '2026-12-01T00:00:00.000Z',
              endDate: '2027-01-31T00:00:00.000Z',
              startAtIso: '2026-12-01T00:00:00+05:30',
              expiresAtIso: '2027-01-31T23:59:59+05:30',
              status: 'CANCELLED',
              computedStatus: 'CANCELLED',
              depositPaise: 100000,
              hasPendingRenewal: false,
              hall: { name: 'Hall 01 — Combined Study Hall', code: 'HALL-01' },
              seat: { seatNumber: '05' },
              timeSlot: {
                name: 'Full Day Access',
                startTime: '08:00',
                endTime: '22:00',
              },
              plan: {
                name: 'Cancelled Monthly Plan',
                durationValue: 1,
                durationUnit: 'MONTHS',
              },
            },
          ],
        });
      }
      if (url === '/api/booking/my') {
        return Promise.resolve({
          success: true,
          bookings: [
            {
              id: 'bk-cancelled',
              bookingCode: 'SB-2026-0001',
              startDate: '2026-12-01T00:00:00.000Z',
              endDate: '2027-01-31T00:00:00.000Z',
              confirmedAt: '2026-12-01T00:00:00.000Z',
              bookingStatus: 'CANCELLED',
              paymentStatus: 'VERIFIED',
              hall: {
                id: 'h1',
                code: 'HALL-01',
                name: 'Hall 01 — Combined Study Hall',
              },
              seat: { id: 's5', seatNumber: '05', rowIndex: 1 },
              timeSlot: {
                id: 't1',
                name: 'Full Day Access',
                startTime: '08:00',
                endTime: '22:00',
              },
              plan: { id: 'p1', name: 'Cancelled Monthly Plan' },
            },
          ],
        });
      }
      return Promise.resolve({ success: true });
    });

    render(
      <MemoryRouter>
        <StudentDashboardPage />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText('No Active Membership'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'You currently do not have an active seat booking. Book a seat to start your membership.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Cancelled Monthly Plan'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Renew Membership/i),
    ).not.toBeInTheDocument();

    const bookLinks = screen.getAllByRole('link', { name: /Book a Seat/i });
    expect(bookLinks.length).toBeGreaterThanOrEqual(1);
    expect(bookLinks[0]).toHaveAttribute('href', '/student/book-seat');
  });

  it('shows pending booking as Awaiting Payment Verification and keeps No Active Membership until approved', async () => {
    apiFetchMock.mockImplementation((url: string) => {
      if (url === '/api/booking/my-membership') {
        return Promise.resolve({
          success: true,
          serverNow: '2026-12-31T08:00:00.000Z',
          activeMembership: null,
          memberships: [],
        });
      }
      if (url === '/api/booking/my') {
        return Promise.resolve({
          success: true,
          bookings: [
            {
              id: 'bk-pending',
              bookingCode: 'SB-2026-0002',
              startDate: '2027-01-01T00:00:00.000Z',
              endDate: '2027-01-31T00:00:00.000Z',
              confirmedAt: null,
              bookingStatus: 'PAYMENT_UNDER_REVIEW',
              paymentStatus: 'PROOF_SUBMITTED',
              hall: {
                id: 'h1',
                code: 'HALL-01',
                name: 'Hall 01 — Combined Study Hall',
              },
              seat: { id: 's8', seatNumber: '08', rowIndex: 1 },
              timeSlot: {
                id: 't1',
                name: 'Full Day Access',
                startTime: '08:00',
                endTime: '22:00',
              },
              plan: { id: 'p1', name: '1 Month Plan' },
            },
          ],
        });
      }
      return Promise.resolve({ success: true });
    });

    render(
      <MemoryRouter>
        <StudentDashboardPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(
        screen.getByText('Awaiting Payment Verification'),
      ).toBeInTheDocument();
    });
    expect(screen.getByText('No Active Membership')).toBeInTheDocument();
    expect(
      screen.queryByText(/Live Membership Expiry Countdown/i),
    ).not.toBeInTheDocument();
  });

  it('displays active membership countdown once approved', async () => {
    apiFetchMock.mockImplementation((url: string) => {
      if (url === '/api/booking/my-membership') {
        return Promise.resolve({
          success: true,
          serverNow: '2026-12-31T08:00:00.000Z',
          activeMembership: {
            id: 'mem-active',
            startDate: '2027-01-01T00:00:00.000Z',
            endDate: '2027-01-31T00:00:00.000Z',
            startAtIso: '2027-01-01T00:00:00+05:30',
            expiresAtIso: '2027-01-31T23:59:59+05:30',
            status: 'ACTIVE',
            computedStatus: 'ACTIVE',
            depositPaise: 100000,
            hasPendingRenewal: false,
            hall: { name: 'Hall 01 — Combined Study Hall', code: 'HALL-01' },
            seat: { seatNumber: '08' },
            timeSlot: {
              name: 'Full Day Access',
              startTime: '08:00',
              endTime: '22:00',
            },
            plan: {
              name: '1 Month Plan',
              durationValue: 1,
              durationUnit: 'MONTHS',
            },
          },
          memberships: [],
        });
      }
      if (url === '/api/booking/my') {
        return Promise.resolve({
          success: true,
          bookings: [
            {
              id: 'bk-active',
              bookingCode: 'SB-2026-0002',
              startDate: '2027-01-01T00:00:00.000Z',
              endDate: '2027-01-31T00:00:00.000Z',
              confirmedAt: '2026-12-31T08:00:00.000Z',
              bookingStatus: 'CONFIRMED',
              paymentStatus: 'VERIFIED',
              hall: {
                id: 'h1',
                code: 'HALL-01',
                name: 'Hall 01 — Combined Study Hall',
              },
              seat: { id: 's8', seatNumber: '08', rowIndex: 1 },
              timeSlot: {
                id: 't1',
                name: 'Full Day Access',
                startTime: '08:00',
                endTime: '22:00',
              },
              plan: { id: 'p1', name: '1 Month Plan' },
            },
          ],
        });
      }
      return Promise.resolve({ success: true });
    });

    render(
      <MemoryRouter>
        <StudentDashboardPage />
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole('link', { name: /Renew Membership/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText('No Active Membership')).not.toBeInTheDocument();
  });
});
