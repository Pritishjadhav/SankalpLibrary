import type { GenderEligibility, Prisma } from '@prisma/client';
import { prisma } from '../db/prisma';
import {
  doTimeSlotsOverlap,
  getKolkataTodayIso,
  parseCalendarDate,
} from '../utils/bookingDates';
import { getSignedObjectUrl } from './storageService';

export function checkGenderEligibility(
  studentGender: string | null | undefined,
  hallEligibility: GenderEligibility,
): { eligible: boolean; reason?: string } {
  if (hallEligibility === 'BOYS_AND_GIRLS') {
    return { eligible: true };
  }

  const normalized = (studentGender || '').trim();
  if (hallEligibility === 'BOYS_ONLY') {
    if (normalized === 'Male') return { eligible: true };
    return {
      eligible: false,
      reason:
        'Boys Study Hall is restricted to Male students. You may book the Combined Study Hall or contact library administration for assistance.',
    };
  }

  if (hallEligibility === 'GIRLS_ONLY') {
    if (normalized === 'Female') return { eligible: true };
    return {
      eligible: false,
      reason:
        'Girls Study Hall is restricted to Female students. You may book the Combined Study Hall or contact library administration for assistance.',
    };
  }

  return { eligible: false, reason: 'Not eligible for this hall.' };
}

export async function resolvePlanPricing(params: {
  planId: string;
  hallId: string;
  timeSlotId: string;
  carryForwardDepositPaise?: number;
  admissionType?: 'OLD_ADMISSION' | 'NEW_ADMISSION';
  studentId?: string;
}) {
  const [plan, settings, pricings, heldDepositAgg, studentUser] =
    await Promise.all([
      prisma.membershipPlan.findUnique({ where: { id: params.planId } }),
      prisma.paymentSettings.findUnique({ where: { id: 'default' } }),
      prisma.planPricing.findMany({
        where: {
          planId: params.planId,
          isActive: true,
        },
      }),
      params.studentId
        ? prisma.depositTransaction.aggregate({
            where: { userId: params.studentId, status: 'COLLECTED' },
            _sum: { amountPaise: true },
          })
        : Promise.resolve({ _sum: { amountPaise: 0 } }),
      params.studentId
        ? prisma.user.findUnique({
            where: { id: params.studentId },
            select: { depositExempted: true },
          })
        : Promise.resolve(null),
    ]);

  if (!plan || !plan.isActive) {
    throw new Error('Selected membership plan is not active.');
  }

  // Precedence: (hall + timeSlot) -> (hall only) -> (timeSlot only) -> plan base
  const exactMatch = pricings.find(
    (p) => p.hallId === params.hallId && p.timeSlotId === params.timeSlotId,
  );
  const hallMatch = pricings.find(
    (p) => p.hallId === params.hallId && !p.timeSlotId,
  );
  const slotMatch = pricings.find(
    (p) => !p.hallId && p.timeSlotId === params.timeSlotId,
  );
  const matched = exactMatch ?? hallMatch ?? slotMatch ?? null;

  const baseFeePaise = matched ? matched.feePaise : plan.baseFeePaise;
  if (baseFeePaise <= 0) {
    throw new Error(
      'Membership fee has not been configured by the administrator for this plan yet.',
    );
  }

  const rawDepositPaise =
    matched?.depositPaise !== null && matched?.depositPaise !== undefined
      ? matched.depositPaise
      : plan.depositPaise > 0
        ? plan.depositPaise
        : (settings?.globalDepositPaise ?? 0);

  const heldDepositPaise = heldDepositAgg._sum.amountPaise ?? 0;
  const isDepositExempted = Boolean(studentUser?.depositExempted);
  const effectiveCarryForward =
    params.admissionType === 'OLD_ADMISSION' || isDepositExempted
      ? rawDepositPaise
      : Math.min(
          rawDepositPaise,
          Math.max(
            0,
            params.carryForwardDepositPaise ?? 0,
            heldDepositPaise,
          ),
        );
  const depositPaise =
    params.admissionType === 'OLD_ADMISSION' || isDepositExempted
      ? 0
      : Math.max(0, rawDepositPaise - effectiveCarryForward);
  const discountPaise = Math.min(baseFeePaise, Math.max(0, plan.discountPaise));
  const totalPayablePaise = Math.max(
    0,
    baseFeePaise + depositPaise - discountPaise,
  );

  return {
    plan,
    baseFeePaise,
    depositPaise,
    rawDepositPaise,
    heldDepositPaise,
    isDepositExempted,
    carryForwardAppliedPaise:
      params.admissionType === 'OLD_ADMISSION' || isDepositExempted
        ? 0
        : effectiveCarryForward,
    discountPaise,
    totalPayablePaise,
    settings,
  };
}

function isPostgresConnection(): boolean {
  const isWorker =
    typeof navigator !== 'undefined' &&
    navigator.userAgent === 'Cloudflare-Workers';
  if (isWorker) return false;
  const url = process.env.DATABASE_URL || '';
  return url.startsWith('postgres://') || url.startsWith('postgresql://');
}

/**
 * Verifies seat & hall eligibility, expires stale checkout holds, and enforces
 * atomic concurrency protection on both PostgreSQL (advisory lock) and
 * Cloudflare D1 / SQLite (single-writer transaction + partial unique index).
 */
export async function lockAndVerifySeatAvailability(
  tx: Prisma.TransactionClient,
  params: {
    seatId: string;
    hallId: string;
    timeSlotId: string;
    startDate: Date;
    endDate: Date;
    excludeBookingId?: string;
  },
): Promise<void> {
  if (isPostgresConnection()) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${params.seatId}))`;
  }

  const now = new Date();
  await tx.seatReservation.updateMany({
    where: {
      seatId: params.seatId,
      status: 'ACTIVE',
      kind: 'CHECKOUT_HOLD',
      expiresAt: { lte: now },
    },
    data: {
      status: 'EXPIRED',
      releasedAt: now,
    },
  });

  const [seat, hall, requestedSlot] = await Promise.all([
    tx.seat.findUnique({ where: { id: params.seatId } }),
    tx.hall.findUnique({ where: { id: params.hallId } }),
    tx.studyTimeSlot.findUnique({ where: { id: params.timeSlotId } }),
  ]);

  if (!hall || !hall.isActive || hall.isUnderMaintenance) {
    throw new Error('This study hall is currently unavailable for booking.');
  }

  if (!seat || seat.hallId !== params.hallId || !seat.isActive) {
    throw new Error('Selected seat does not belong to this study hall.');
  }

  if (seat.status === 'MAINTENANCE') {
    throw new Error('Selected seat is currently under maintenance.');
  }

  if (!requestedSlot || !requestedSlot.isActive) {
    throw new Error('Selected study time slot is not active.');
  }

  const overlappingReservations = await tx.seatReservation.findMany({
    where: {
      seatId: params.seatId,
      status: 'ACTIVE',
      ...(params.excludeBookingId
        ? { bookingId: { not: params.excludeBookingId } }
        : {}),
      startDate: { lte: params.endDate },
      endDate: { gte: params.startDate },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    include: {
      timeSlot: {
        select: { isFullDay: true, startTime: true, endTime: true },
      },
    },
  });

  for (const resv of overlappingReservations) {
    if (!hall.allowSharedSlotBooking || requestedSlot.isFullDay) {
      throw new Error(
        'This seat is no longer available for your selected dates. Please select another available seat.',
      );
    }
    if (doTimeSlotsOverlap(requestedSlot, resv.timeSlot)) {
      throw new Error(
        'This seat is already reserved for an overlapping time slot on the selected dates.',
      );
    }
  }
}

export interface SeatAvailabilityOccupant {
  bookingId: string;
  bookingCode: string;
  bookingStatus: string;
  paymentStatus: string;
  studentName: string;
  studentRegId: string | null;
  photoUrl: string | null;
  slotName: string;
  planName: string;
  startDate: string;
  endDate: string;
  baseFeePaise: number;
  depositPaise: number;
  totalPayablePaise: number;
  paidPaise: number;
  latestPaymentId: string | null;
  hasPaymentProof: boolean;
}

export interface UpcomingConfirmedBookingSummary {
  bookingId: string;
  bookingCode: string;
  seatId: string;
  seatNumber: string;
  studentName: string;
  studentRegId: string | null;
  slotName: string;
  startDate: string;
  endDate: string;
  paymentStatus: string;
  depositVerificationStatus: string;
}

export async function getHallSeatAvailability(params: {
  hallId: string;
  startDate: Date;
  endDate: Date;
  timeSlotId?: string;
  currentUserId?: string;
  includeOccupantDetails?: boolean;
}) {
  const now = new Date();
  const today = parseCalendarDate(getKolkataTodayIso());

  const [hall, requestedSlot] = await Promise.all([
    prisma.hall.findUnique({
      where: { id: params.hallId },
      include: {
        seatLayout: true,
        seats: {
          where: { isActive: true },
          orderBy: [
            { rowIndex: 'asc' },
            { colIndex: 'asc' },
            { seatNumber: 'asc' },
          ],
        },
        hallTimeSlots: {
          where: { isActive: true },
          include: { timeSlot: true },
        },
      },
    }),
    params.timeSlotId
      ? prisma.studyTimeSlot.findUnique({ where: { id: params.timeSlotId } })
      : Promise.resolve(null),
  ]);

  if (!hall || !hall.isActive) {
    return null;
  }

  const [reservations, upcomingConfirmedRows] = await Promise.all([
    prisma.seatReservation.findMany({
      where: {
        hallId: params.hallId,
        status: 'ACTIVE',
        startDate: { lte: params.endDate },
        endDate: { gte: params.startDate },
        booking: {
          bookingStatus: {
            in: [
              'CONFIRMED',
              'CHECKOUT_HOLD',
              'PAYMENT_UNDER_REVIEW',
              'ADDITIONAL_INFO_REQUIRED',
            ],
          },
          student: { deletedAt: null },
        },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      include: {
        timeSlot: {
          select: {
            name: true,
            isFullDay: true,
            startTime: true,
            endTime: true,
          },
        },
        booking: {
          select: {
            id: true,
            studentId: true,
            bookingCode: true,
            bookingStatus: true,
            paymentStatus: true,
            startDate: true,
            endDate: true,
            baseFeePaise: true,
            depositPaise: true,
            totalPayablePaise: true,
            paidPaise: true,
            plan: { select: { name: true } },
            payments: params.includeOccupantDetails
              ? {
                  orderBy: { createdAt: 'desc' },
                  take: 1,
                  select: {
                    id: true,
                    _count: { select: { proofs: true } },
                  },
                }
              : false,
            student: {
              select: {
                fullName: true,
                studentRegId: true,
                documents: params.includeOccupantDetails
                  ? {
                      where: { kind: 'PHOTO' },
                      select: { storageKey: true, mimeType: true },
                      take: 1,
                    }
                  : false,
              },
            },
          },
        },
      },
    }),
    params.includeOccupantDetails
      ? prisma.seatReservation.findMany({
          where: {
            hallId: params.hallId,
            status: 'ACTIVE',
            kind: 'CONFIRMED',
            startDate: { gt: params.endDate > today ? params.endDate : today },
            booking: {
              bookingStatus: 'CONFIRMED',
              student: { deletedAt: null },
            },
          },
          orderBy: { startDate: 'asc' },
          include: {
            seat: { select: { id: true, seatNumber: true } },
            timeSlot: {
              select: {
                name: true,
                isFullDay: true,
                startTime: true,
                endTime: true,
              },
            },
            booking: {
              select: {
                id: true,
                bookingCode: true,
                startDate: true,
                endDate: true,
                paymentStatus: true,
                depositVerificationStatus: true,
                student: {
                  select: { fullName: true, studentRegId: true },
                },
              },
            },
          },
        })
      : Promise.resolve([]),
  ]);

  const seats = await Promise.all(
    hall.seats.map(async (seat) => {
      if (seat.status === 'MAINTENANCE' || hall.isUnderMaintenance) {
        return {
          ...seat,
          availabilityStatus: 'MAINTENANCE' as const,
          isMySeat: false,
          occupant: null as SeatAvailabilityOccupant | null,
        };
      }

      const seatResvs = reservations.filter((r) => r.seatId === seat.id);
      const relevant = seatResvs.filter((r) => {
        if (
          !requestedSlot ||
          !hall.allowSharedSlotBooking ||
          requestedSlot.isFullDay
        ) {
          return true;
        }
        return doTimeSlotsOverlap(requestedSlot, r.timeSlot);
      });

      const isMySeat = params.currentUserId
        ? relevant.some((r) => r.booking?.studentId === params.currentUserId)
        : false;

      const confirmedResv = relevant.find((r) => r.kind === 'CONFIRMED');
      const primaryResv = confirmedResv ?? relevant[0] ?? null;

      if (!primaryResv) {
        return {
          ...seat,
          availabilityStatus: 'AVAILABLE' as const,
          isMySeat: false,
          occupant: null as SeatAvailabilityOccupant | null,
        };
      }

      let occupant: SeatAvailabilityOccupant | null = null;
      if (params.includeOccupantDetails && primaryResv.booking) {
        const b = primaryResv.booking;
        const docs = Array.isArray(b.student.documents)
          ? b.student.documents
          : [];
        const photoDoc = docs[0];
        const photoUrl = photoDoc
          ? await getSignedObjectUrl(photoDoc.storageKey, photoDoc.mimeType, 300)
          : null;
        const payments = (Array.isArray(b.payments) ? b.payments : []) as Array<{
          id: string;
          _count?: { proofs?: number };
        }>;
        occupant = {
          bookingId: b.id,
          bookingCode: b.bookingCode,
          bookingStatus: b.bookingStatus,
          paymentStatus: b.paymentStatus,
          studentName: b.student.fullName,
          studentRegId: b.student.studentRegId,
          photoUrl,
          slotName: primaryResv.timeSlot.name,
          planName: b.plan.name,
          startDate: b.startDate.toISOString().slice(0, 10),
          endDate: b.endDate.toISOString().slice(0, 10),
          baseFeePaise: b.baseFeePaise,
          depositPaise: b.depositPaise,
          totalPayablePaise: b.totalPayablePaise,
          paidPaise: b.paidPaise,
          latestPaymentId: payments[0]?.id ?? null,
          hasPaymentProof: (payments[0]?._count?.proofs ?? 0) > 0,
        };
      }

      return {
        ...seat,
        availabilityStatus: confirmedResv
          ? ('CONFIRMED' as const)
          : ('TEMP_RESERVED' as const),
        isMySeat,
        occupant,
      };
    }),
  );

  const stats = {
    totalSeats: seats.length,
    availableSeats: seats.filter((s) => s.availabilityStatus === 'AVAILABLE')
      .length,
    confirmedSeats: seats.filter((s) => s.availabilityStatus === 'CONFIRMED')
      .length,
    tempReservedSeats: seats.filter(
      (s) => s.availabilityStatus === 'TEMP_RESERVED',
    ).length,
    maintenanceSeats: seats.filter(
      (s) => s.availabilityStatus === 'MAINTENANCE',
    ).length,
  };

  const upcomingConfirmedBookings: UpcomingConfirmedBookingSummary[] =
    upcomingConfirmedRows
      .filter((r): r is typeof r & { booking: NonNullable<typeof r.booking> } => {
        if (!r.booking) return false;
        if (
          !requestedSlot ||
          !hall.allowSharedSlotBooking ||
          requestedSlot.isFullDay
        ) {
          return true;
        }
        return doTimeSlotsOverlap(requestedSlot, r.timeSlot);
      })
      .map((r) => {
        const booking = r.booking!;
        return {
          bookingId: booking.id,
          bookingCode: booking.bookingCode,
          seatId: r.seat.id,
          seatNumber: r.seat.seatNumber,
          studentName: booking.student.fullName,
          studentRegId: booking.student.studentRegId,
          slotName: r.timeSlot.name,
          startDate: booking.startDate.toISOString().slice(0, 10),
          endDate: booking.endDate.toISOString().slice(0, 10),
          paymentStatus: booking.paymentStatus,
          depositVerificationStatus: booking.depositVerificationStatus,
        };
      });

  return {
    hall,
    seats,
    stats,
    upcomingConfirmedBookings,
  };
}

/**
 * Guarantees that confirming a booking or approving an eligible payment
 * leaves an `ACTIVE` `CONFIRMED` `SeatReservation` row even if a prior
 * checkout hold had expired before admin approval.
 */
export async function ensureConfirmedSeatReservation(
  tx: Prisma.TransactionClient,
  booking: {
    id: string;
    hallId: string;
    seatId: string;
    timeSlotId: string;
    startDate: Date;
    endDate: Date;
  },
): Promise<void> {
  const updatedActive = await tx.seatReservation.updateMany({
    where: { bookingId: booking.id, status: 'ACTIVE' },
    data: { kind: 'CONFIRMED', expiresAt: null, releasedAt: null },
  });
  if (updatedActive.count > 0) return;

  const existing = await tx.seatReservation.findFirst({
    where: { bookingId: booking.id },
    orderBy: { createdAt: 'desc' },
  });
  if (existing) {
    await tx.seatReservation.update({
      where: { id: existing.id },
      data: {
        status: 'ACTIVE',
        kind: 'CONFIRMED',
        expiresAt: null,
        releasedAt: null,
      },
    });
    return;
  }

  await tx.seatReservation.create({
    data: {
      bookingId: booking.id,
      hallId: booking.hallId,
      seatId: booking.seatId,
      timeSlotId: booking.timeSlotId,
      startDate: booking.startDate,
      endDate: booking.endDate,
      kind: 'CONFIRMED',
      status: 'ACTIVE',
      expiresAt: null,
    },
  });
}
