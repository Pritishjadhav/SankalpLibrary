import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MyMembershipPage from './MyMembershipPage';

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

describe('MyMembershipPage cancelled vs active state', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows No Active Membership while preserving cancelled membership in history', async () => {
    apiFetchMock.mockResolvedValue({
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
            name: '1 Month Plan',
            durationValue: 1,
            durationUnit: 'MONTHS',
          },
          booking: {
            id: 'bk-cancelled',
            bookingCode: 'SB-2026-0001',
            bookingStatus: 'CANCELLED',
            cancellationRequests: [],
          },
        },
      ],
    });

    render(
      <MemoryRouter>
        <MyMembershipPage />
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
      screen.getByText('Previous Membership History'),
    ).toBeInTheDocument();
    expect(screen.getByText('CANCELLED')).toBeInTheDocument();
    expect(
      screen.queryByText(/Live Membership Expiry Countdown/i),
    ).not.toBeInTheDocument();
  });
});
