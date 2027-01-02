import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BookSeatPage from './BookSeatPage';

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

describe('BookSeatPage start date and billing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (!globalThis.ResizeObserver) {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
  });

  it('keeps Membership Start Date empty by default, allows previous dates, and enables checkout only after selection', async () => {
    apiFetchMock.mockImplementation((url: string) => {
      if (url === '/api/booking/halls') {
        return Promise.resolve({
          success: true,
          eligibility: {
            profileComplete: true,
            completionPercentage: 100,
            missingFields: [],
            gender: 'Male',
            activeBooking: null,
          },
          halls: [
            {
              id: 'hall-1',
              code: 'HALL-01',
              name: 'Hall 01 — Combined Study Hall',
              description: 'Combined hall',
              genderEligibility: 'BOYS_AND_GIRLS',
              totalCapacity: 60,
              openingHours: '08:00 AM – 10:00 PM',
              facilities: ['High-Speed Wi-Fi', 'AC'],
              imageUrl: null,
              eligible: true,
              eligibilityReason: null,
              startingPricePaise: 70000,
              stats: {
                total: 60,
                available: 60,
                occupied: 0,
                reserved: 0,
                blocked: 0,
              },
              timeSlots: [
                {
                  id: 'slot-full',
                  name: 'Full Day Access',
                  startTime: '08:00',
                  endTime: '22:00',
                  isFullDay: true,
                },
              ],
            },
          ],
          plans: [
            {
              id: 'plan-1m',
              name: '1 Month Plan',
              description: 'Monthly plan',
              durationValue: 1,
              durationUnit: 'MONTHS',
              baseFeePaise: 70000,
              depositPaise: 100000,
              discountPaise: 0,
            },
          ],
        });
      }
      if (url.startsWith('/api/booking/halls/hall-1/seats')) {
        return Promise.resolve({
          success: true,
          hall: {
            id: 'hall-1',
            code: 'HALL-01',
            name: 'Hall 01 — Combined Study Hall',
            genderEligibility: 'BOYS_AND_GIRLS',
            totalCapacity: 60,
            timeSlots: [
              {
                id: 'slot-full',
                name: 'Full Day Access',
                startTime: '08:00',
                endTime: '22:00',
                isFullDay: true,
              },
            ],
          },
          seats: [
            {
              id: 'seat-h1-1',
              seatNumber: 'C-01',
              rowIndex: 1,
              colIndex: 3,
              side: 'FIRST',
              availabilityStatus: 'AVAILABLE',
            },
          ],
        });
      }
      if (url === '/api/booking/preview') {
        return Promise.resolve({
          success: true,
          summary: {
            startDate: '2026-12-25',
            planStartDate: '2027-01-01',
            endMonth: '2027-01',
            endDate: '2027-01-31',
            durationValue: 1,
            durationUnit: 'MONTHS',
            planName: '1 Month Plan',
            extraDays: 7,
            extraDayRatePaise: 2333,
            extraChargesPaise: 16331,
            fullMonths: 1,
            monthlyFeePaise: 70000,
            baseFeePaise: 70000,
            totalMembershipFeePaise: 86331,
            depositPaise: 100000,
            carryForwardAppliedPaise: 0,
            discountPaise: 0,
            totalPayablePaise: 186331,
            monthBreakdown: [
              {
                month: '2026-12',
                label: 'December 2026',
                type: 'PARTIAL',
                days: 7,
                amountPaise: 16331,
              },
              {
                month: '2027-01',
                label: 'January 2027',
                type: 'FULL',
                days: 31,
                amountPaise: 70000,
              },
            ],
            paymentSettings: {
              recipientName: 'Sankalp Abhyasika',
              upiId: 'sankalp@upi',
              instructions: '',
              supportContact: '+91 7755999944',
              checkoutHoldMinutes: 15,
              cancellationPolicy: '',
              depositPolicy: '',
              qrUrl: null,
            },
          },
        });
      }
      return Promise.resolve({ success: true, bookings: [] });
    });

    render(
      <MemoryRouter>
        <BookSeatPage />
      </MemoryRouter>,
    );

    const selectHallBtn = await screen.findByRole('button', {
      name: /Select Hall & Choose Seat/i,
    });
    fireEvent.click(selectHallBtn);

    const dateInput = (await screen.findByLabelText(
      'Membership Start Date',
    )) as HTMLInputElement;
    expect(dateInput.value).toBe('');
    expect(dateInput).not.toHaveAttribute('min');
    expect(
      screen.getByText('Select membership start date'),
    ).toBeInTheDocument();

    const proceedBtn = screen.getByRole('button', {
      name: /Proceed to Payment Checkout/i,
    });
    expect(proceedBtn).toBeDisabled();

    // Select seat 01 and choose a previous date (25/12/2026) and end month (January 2027)
    const seatBtn = await screen.findByRole('button', { name: /01/i });
    fireEvent.click(seatBtn);
    fireEvent.change(dateInput, { target: { value: '2026-12-25' } });
    fireEvent.click(
      screen.getByRole('button', { name: /Membership End Month/i }),
    );
    fireEvent.click(
      await screen.findByRole('option', { name: 'January 2027' }),
    );

    // Still disabled until Admission Type is selected
    expect(proceedBtn).toBeDisabled();

    const newAdmissionBtn = screen.getByRole('button', {
      name: /New Admission/i,
    });
    fireEvent.click(newAdmissionBtn);

    await waitFor(() => {
      expect(screen.getByText('₹1,863.31')).toBeInTheDocument();
    });
    expect(screen.getByText('Selected: 25/12/2026')).toBeInTheDocument();
    expect(screen.getAllByText('₹163.31').length).toBeGreaterThanOrEqual(1);
    expect(proceedBtn).not.toBeDisabled();
  });

  it('hides refundable deposit for Old Admission and shows verification notice', async () => {
    apiFetchMock.mockImplementation((url: string, opts?: { body?: string }) => {
      if (url === '/api/booking/halls') {
        return Promise.resolve({
          success: true,
          eligibility: {
            profileComplete: true,
            completionPercentage: 100,
            missingFields: [],
            gender: 'Male',
            activeBooking: null,
          },
          halls: [
            {
              id: 'hall-1',
              code: 'HALL-01',
              name: 'Hall 01 — Combined Study Hall',
              description: 'Combined hall',
              genderEligibility: 'BOYS_AND_GIRLS',
              totalCapacity: 60,
              openingHours: '08:00 AM – 10:00 PM',
              facilities: ['High-Speed Wi-Fi', 'AC'],
              imageUrl: null,
              eligible: true,
              eligibilityReason: null,
              startingPricePaise: 70000,
              stats: { total: 60, available: 60, occupied: 0, reserved: 0, blocked: 0 },
              timeSlots: [
                {
                  id: 'slot-full',
                  name: 'Full Day Access',
                  startTime: '08:00',
                  endTime: '22:00',
                  isFullDay: true,
                },
              ],
            },
          ],
          plans: [
            {
              id: 'plan-1m',
              name: '1 Month Plan',
              description: 'Monthly plan',
              durationValue: 1,
              durationUnit: 'MONTHS',
              baseFeePaise: 70000,
              depositPaise: 100000,
              discountPaise: 0,
            },
          ],
        });
      }
      if (url.startsWith('/api/booking/halls/hall-1/seats')) {
        return Promise.resolve({
          success: true,
          hall: {
            id: 'hall-1',
            code: 'HALL-01',
            name: 'Hall 01 — Combined Study Hall',
            genderEligibility: 'BOYS_AND_GIRLS',
            totalCapacity: 60,
            timeSlots: [
              {
                id: 'slot-full',
                name: 'Full Day Access',
                startTime: '08:00',
                endTime: '22:00',
                isFullDay: true,
              },
            ],
          },
          seats: [
            {
              id: 'seat-h1-1',
              seatNumber: 'C-01',
              rowIndex: 1,
              colIndex: 3,
              side: 'FIRST',
              availabilityStatus: 'AVAILABLE',
            },
          ],
        });
      }
      if (url === '/api/booking/preview') {
        const parsed = opts?.body ? JSON.parse(opts.body) : {};
        const isOld = parsed.admissionType === 'OLD_ADMISSION';
        return Promise.resolve({
          success: true,
          summary: {
            startDate: '2027-01-01',
            planStartDate: '2027-01-01',
            endMonth: '2027-01',
            endDate: '2027-01-31',
            durationValue: 1,
            durationUnit: 'MONTHS',
            planName: '1 Month Plan',
            extraDays: 0,
            extraDayRatePaise: 2333,
            extraChargesPaise: 0,
            fullMonths: 1,
            monthlyFeePaise: 70000,
            baseFeePaise: 70000,
            totalMembershipFeePaise: 70000,
            depositPaise: isOld ? 0 : 100000,
            admissionType: parsed.admissionType ?? 'NEW_ADMISSION',
            depositNotice: isOld
              ? 'Refundable deposit already paid — subject to admin verification.'
              : null,
            carryForwardAppliedPaise: 0,
            discountPaise: 0,
            totalPayablePaise: isOld ? 70000 : 170000,
            paymentSettings: {
              recipientName: 'Sankalp Abhyasika',
              upiId: 'sankalp@upi',
              instructions: '',
              supportContact: '+91 7755999944',
              checkoutHoldMinutes: 15,
              cancellationPolicy: '',
              depositPolicy: '',
              qrUrl: null,
            },
          },
        });
      }
      return Promise.resolve({ success: true, bookings: [] });
    });

    render(
      <MemoryRouter>
        <BookSeatPage />
      </MemoryRouter>,
    );

    fireEvent.click(
      await screen.findByRole('button', { name: /Select Hall & Choose Seat/i }),
    );
    fireEvent.click(await screen.findByRole('button', { name: /01/i }));
    fireEvent.change(await screen.findByLabelText('Membership Start Date'), {
      target: { value: '2027-01-01' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Membership End Month/i }),
    );
    fireEvent.click(
      await screen.findByRole('option', { name: 'January 2027' }),
    );
    fireEvent.click(screen.getByRole('button', { name: /Old Admission/i }));

    await waitFor(() => {
      expect(
        screen.getByText(
          /Refundable deposit already paid — subject to admin verification\./i,
        ),
      ).toBeInTheDocument();
    });
    expect(screen.getAllByText('₹700').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Refundable Deposit')).not.toBeInTheDocument();
  });

  it('blocks booking when profile completion is below 100%', async () => {
    apiFetchMock.mockImplementation((url: string) => {
      if (url === '/api/booking/halls') {
        return Promise.resolve({
          success: true,
          eligibility: {
            profileComplete: false,
            completionPercentage: 68,
            missingFields: ['Mobile Number', 'Aadhaar / ID Proof'],
            gender: null,
            activeBooking: null,
          },
          halls: [],
          plans: [],
        });
      }
      return Promise.resolve({ success: true, bookings: [] });
    });

    render(
      <MemoryRouter>
        <BookSeatPage />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(
        /Please complete your profile, including identity verification, competitive examination preparation and educational information, before booking a seat\./i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/68% complete/i)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Complete My Profile/i }),
    ).toHaveAttribute('href', '/student/profile');
  });
});
