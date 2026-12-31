import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lockAndVerifySeatAvailability } from './bookingAvailabilityService';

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
