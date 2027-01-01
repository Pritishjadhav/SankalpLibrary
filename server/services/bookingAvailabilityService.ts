import type { GenderEligibility, Prisma } from '@prisma/client';
import { prisma } from '../db/prisma';
import { doTimeSlotsOverlap } from '../utils/bookingDates';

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
