import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../db/prisma';
import {
  getHallSeatAvailability,
  lockAndVerifySeatAvailability,
} from './bookingAvailabilityService';

describe('lockAndVerifySeatAvailability (D1 / SQLite compatibility)', () => {
  const origDbUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    process.env.DATABASE_URL = 'file:./prisma/dev.db';
  });

  afterEach(() => {
    if (origDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = origDbUrl;
  });

  function makeMockTx(overrides: {
    overlapping?: Array<{
      timeSlot: { isFullDay: boolean; startTime: string; endTime: string };
    }>;
    allowSharedSlotBooking?: boolean;
    requestedFullDay?: boolean;
    requestedStart?: string;
    requestedEnd?: string;
  } = {}) {
    const executeRaw = vi.fn();
    const updateMany = vi.fn().mockResolvedValue({ count: 0 });
    const tx = {
      $executeRaw: executeRaw,
      seatReservation: {
        updateMany,
        findMany: vi.fn().mockResolvedValue(overrides.overlapping ?? []),
      },
      seat: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'seat-h1-1',
          hallId: 'hall-1',
          isActive: true,
          status: 'AVAILABLE',
        }),
      },
      hall: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'hall-1',
          isActive: true,
          isUnderMaintenance: false,
          allowSharedSlotBooking: overrides.allowSharedSlotBooking ?? false,
        }),
      },
      studyTimeSlot: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'slot-full',
          isActive: true,
          isFullDay: overrides.requestedFullDay ?? true,
          startTime: overrides.requestedStart ?? '08:00',
          endTime: overrides.requestedEnd ?? '22:00',
        }),
      },
    };
    return { tx, executeRaw, updateMany };
  }

  it('does not invoke PostgreSQL hashtext/pg_advisory_xact_lock on D1/SQLite and expires stale holds', async () => {
    const { tx, executeRaw, updateMany } = makeMockTx();

    await lockAndVerifySeatAvailability(tx as never, {
      seatId: 'seat-h1-1',
      hallId: 'hall-1',
      timeSlotId: 'slot-full',
      startDate: new Date('2027-01-25T00:00:00Z'),
      endDate: new Date('2027-02-28T00:00:00Z'),
    });

    expect(executeRaw).not.toHaveBeenCalled();
    expect(updateMany).toHaveBeenCalledTimes(1);
  });

  it('rejects overlapping membership periods with a user-friendly message', async () => {
    const { tx } = makeMockTx({
      overlapping: [
        {
          timeSlot: { isFullDay: true, startTime: '08:00', endTime: '22:00' },
        },
      ],
    });

    await expect(
      lockAndVerifySeatAvailability(tx as never, {
        seatId: 'seat-h1-1',
        hallId: 'hall-1',
        timeSlotId: 'slot-full',
        startDate: new Date('2027-01-25T00:00:00Z'),
        endDate: new Date('2027-02-28T00:00:00Z'),
      }),
    ).rejects.toThrow(
      'This seat is no longer available for your selected dates. Please select another available seat.',
    );
  });

  it('rejects conflicting study time slots when shared slot booking is enabled', async () => {
    const { tx } = makeMockTx({
      allowSharedSlotBooking: true,
      requestedFullDay: false,
      requestedStart: '08:00',
      requestedEnd: '15:00',
      overlapping: [
        {
          timeSlot: { isFullDay: false, startTime: '14:00', endTime: '22:00' },
        },
      ],
    });

    await expect(
      lockAndVerifySeatAvailability(tx as never, {
        seatId: 'seat-h1-1',
        hallId: 'hall-1',
        timeSlotId: 'slot-morning',
        startDate: new Date('2027-01-25T00:00:00Z'),
        endDate: new Date('2027-02-28T00:00:00Z'),
      }),
    ).rejects.toThrow(
      'This seat is already reserved for an overlapping time slot on the selected dates.',
    );
  });
});

describe('getHallSeatAvailability (centralized counts & status)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('counts 3 confirmed seats (paid, pending deposit, ₹0 exemption), 1 temp reserved, and 1 blocked accurately', async () => {
    vi.spyOn(prisma.hall, 'findUnique').mockResolvedValue({
      id: 'hall-01',
      code: 'HALL-01',
      name: 'Hall 1',
      isActive: true,
      isUnderMaintenance: false,
      allowSharedSlotBooking: false,
      totalCapacity: 5,
      seatLayout: null,
      hallTimeSlots: [],
      seats: [
        { id: 's-1', seatNumber: 'C-01', rowIndex: 1, colIndex: 1, status: 'AVAILABLE' },
        { id: 's-2', seatNumber: 'C-02', rowIndex: 1, colIndex: 2, status: 'MAINTENANCE' },
        { id: 's-7', seatNumber: 'C-07', rowIndex: 2, colIndex: 1, status: 'AVAILABLE' },
        { id: 's-30', seatNumber: 'C-30', rowIndex: 3, colIndex: 1, status: 'AVAILABLE' },
        { id: 's-34', seatNumber: 'C-34', rowIndex: 3, colIndex: 5, status: 'AVAILABLE' },
      ],
    } as never);

    vi.spyOn(prisma.seatReservation, 'findMany')
      .mockResolvedValueOnce([
        {
          seatId: 's-7',
          kind: 'CONFIRMED',
          timeSlot: { name: 'Full Day', isFullDay: true, startTime: '08:00', endTime: '22:00' },
          booking: {
            id: 'b-10',
            studentId: 'stu-1',
            bookingCode: 'SLB-2027-0010',
            bookingStatus: 'CONFIRMED',
            paymentStatus: 'PARTIALLY_PAID',
            startDate: new Date('2027-01-17T00:00:00Z'),
            endDate: new Date('2027-02-28T00:00:00Z'),
            baseFeePaise: 109657,
            depositPaise: 0,
            totalPayablePaise: 109657,
            paidPaise: 109657,
            plan: { name: '1 Month' },
            payments: [],
            student: { fullName: 'Samruddhi', studentRegId: 'SL-1', documents: [] },
          },
        },
        {
          seatId: 's-30',
          kind: 'CONFIRMED',
          timeSlot: { name: 'Full Day', isFullDay: true, startTime: '08:00', endTime: '22:00' },
          booking: {
            id: 'b-3',
            studentId: 'stu-2',
            bookingCode: 'SLB-2027-0003',
            bookingStatus: 'CONFIRMED',
            paymentStatus: 'VERIFIED',
            startDate: new Date('2027-01-01T00:00:00Z'),
            endDate: new Date('2027-01-31T00:00:00Z'),
            baseFeePaise: 70000,
            depositPaise: 0,
            totalPayablePaise: 70000,
            paidPaise: 70000,
            plan: { name: '1 Month' },
            payments: [],
            student: { fullName: 'Payal', studentRegId: 'SL-2', documents: [] },
          },
        },
        {
          seatId: 's-34',
          kind: 'CONFIRMED',
          timeSlot: { name: 'Full Day', isFullDay: true, startTime: '08:00', endTime: '22:00' },
          booking: {
            id: 'b-5',
            studentId: 'stu-3',
            bookingCode: 'SLB-2027-0005',
            bookingStatus: 'CONFIRMED',
            paymentStatus: 'VERIFIED',
            startDate: new Date('2027-01-01T00:00:00Z'),
            endDate: new Date('2027-01-31T00:00:00Z'),
            baseFeePaise: 70000,
            depositPaise: 100000,
            totalPayablePaise: 170000,
            paidPaise: 170000,
            plan: { name: '1 Month' },
            payments: [],
            student: { fullName: 'Prathamesh', studentRegId: 'SL-3', documents: [] },
          },
        },
        {
          seatId: 's-1',
          kind: 'CHECKOUT_HOLD',
          timeSlot: { name: 'Full Day', isFullDay: true, startTime: '08:00', endTime: '22:00' },
          booking: {
            id: 'b-hold',
            studentId: 'stu-4',
            bookingCode: 'SLB-2027-0099',
            bookingStatus: 'CHECKOUT_HOLD',
            paymentStatus: 'PENDING',
            startDate: new Date('2027-01-01T00:00:00Z'),
            endDate: new Date('2027-01-31T00:00:00Z'),
            baseFeePaise: 70000,
            depositPaise: 100000,
            totalPayablePaise: 170000,
            paidPaise: 0,
            plan: { name: '1 Month' },
            payments: [],
            student: { fullName: 'Hold Student', studentRegId: 'SL-4', documents: [] },
          },
        },
      ] as never)
      .mockResolvedValueOnce([] as never);

    const res = await getHallSeatAvailability({
      hallId: 'hall-01',
      startDate: new Date('2027-01-01T00:00:00Z'),
      endDate: new Date('2027-02-28T00:00:00Z'),
      includeOccupantDetails: true,
    });

    expect(res).not.toBeNull();
    expect(res!.stats).toEqual({
      totalSeats: 5,
      availableSeats: 0,
      confirmedSeats: 3,
      tempReservedSeats: 1,
      maintenanceSeats: 1,
    });
    expect(
      res!.stats.availableSeats +
        res!.stats.confirmedSeats +
        res!.stats.tempReservedSeats +
        res!.stats.maintenanceSeats,
    ).toBe(res!.stats.totalSeats);
  });
});
