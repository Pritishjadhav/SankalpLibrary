import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { prisma } from '../db/prisma';
import {
  requireAuth,
  requireRole,
  requireSameOrigin,
} from '../middleware/auth';
import {
  checkGenderEligibility,
  lockAndVerifySeatAvailability,
  resolvePlanPricing,
} from '../services/bookingAvailabilityService';
import { generateBookingCode } from '../services/counterService';
import {
  createNotification,
  notifyActiveAdmins,
} from '../services/notificationService';
import {
  generateBookingTicketPdfBuffer,
  generatePaymentReceiptPdfBuffer,
} from '../services/pdfService';
import {
  getSignedObjectUrl,
  storePrivateObject,
  validateMagicBytes,
} from '../services/storageService';
import {
  computeCalendarBilling,
  computeCalendarMonthRangeBilling,
  formatInr,
  getLastDayOfMonthIso,
} from '../../src/utils/membershipBilling';
import {
  calculateMembershipEndDate,
  doTimeSlotsOverlap,
  getKolkataTodayIso,
  parseCalendarDate,
} from '../utils/bookingDates';
import { stripControlChars } from '../utils/sanitize';

export const bookingRouter = Router();

bookingRouter.use(requireAuth, requireRole('STUDENT'), requireSameOrigin);

const proofUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const PROOF_MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

function getMissingProfileFields(
  profile: {
    fullName?: string | null;
    gender?: string | null;
    dateOfBirth?: Date | null;
    mobileNumber?: string | null;
    residentialAddress?: string | null;
    idProofType?: string | null;
    preparingFor?: string | null;
    highestEducation?: string | null;
    privacyAcknowledged?: boolean;
  } | null,
  docs: Array<{ kind: string }>,
): string[] {
  const missing: string[] = [];
  const kinds = new Set(docs.map((d) => d.kind));
  if (!kinds.has('PHOTO')) missing.push('Profile Photograph');
  if (!profile?.gender) missing.push('Personal Information');
  if (!profile?.residentialAddress) missing.push('Residential Address');
  if (!profile?.preparingFor) missing.push('Competitive Examination Details');
  if (!profile?.highestEducation) missing.push('Educational Information');
  if (!profile?.privacyAcknowledged) missing.push('Privacy Acknowledgement');
  return missing;
}

bookingRouter.get('/halls', async (req, res) => {
  try {
    const userId = req.authUser!.id;
    const today = parseCalendarDate(getKolkataTodayIso());
    const startDate =
      typeof req.query.startDate === 'string' && req.query.startDate
        ? parseCalendarDate(req.query.startDate)
        : today;
    const endDate =
      typeof req.query.endDate === 'string' && req.query.endDate
        ? parseCalendarDate(req.query.endDate)
        : startDate;

    const [student, halls, activePlans] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          studentProfile: true,
          documents: { select: { kind: true } },
        },
      }),
      prisma.hall.findMany({
        where: { isActive: true },
        orderBy: { displayOrder: 'asc' },
        include: {
          facilities: { where: { isEnabled: true }, orderBy: { name: 'asc' } },
          seats: { where: { isActive: true } },
          hallTimeSlots: {
            where: { isActive: true },
            include: { timeSlot: true },
          },
          planPricings: { where: { isActive: true } },
        },
      }),
      prisma.membershipPlan.findMany({
        where: { isActive: true },
        orderBy: { displayOrder: 'asc' },
      }),
    ]);

    const profileComplete = Boolean(student?.studentProfile?.isComplete);
    const missingFields = getMissingProfileFields(
      student?.studentProfile ?? null,
      student?.documents ?? [],
    );

    const now = new Date();
    const activeReservations = await prisma.seatReservation.findMany({
      where: {
        status: 'ACTIVE',
        startDate: { lte: endDate },
        endDate: { gte: startDate },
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
      select: {
        hallId: true,
        seatId: true,
        kind: true,
      },
    });

    const hallsPayload = await Promise.all(
      halls.map(async (hall) => {
        const eligibility = checkGenderEligibility(
          student?.studentProfile?.gender,
          hall.genderEligibility,
        );

        const photoUrl =
          hall.photoStorageKey && hall.photoMimeType
            ? await getSignedObjectUrl(
                hall.photoStorageKey,
                hall.photoMimeType,
                300,
              )
            : null;

        const hallResv = activeReservations.filter((r) => r.hallId === hall.id);
        const confirmedSeatIds = new Set(
          hallResv.filter((r) => r.kind === 'CONFIRMED').map((r) => r.seatId),
        );
        const reservedSeatIds = new Set(
          hallResv
            .filter(
              (r) =>
                (r.kind === 'CHECKOUT_HOLD' || r.kind === 'ADMIN_HOLD') &&
                !confirmedSeatIds.has(r.seatId),
            )
            .map((r) => r.seatId),
        );

        const maintenanceSeats = hall.seats.filter(
          (s) => s.status === 'MAINTENANCE',
        ).length;
        const bookedSeats = confirmedSeatIds.size;
        const temporarilyReservedSeats = reservedSeatIds.size;
        const totalSeats = hall.seats.length;
        const availableSeats = Math.max(
          0,
          totalSeats - maintenanceSeats - bookedSeats - temporarilyReservedSeats,
        );

        // Compute starting membership price (paise) from active plans
        const candidateFees: number[] = [];
        for (const plan of activePlans) {
          const override = hall.planPricings.find((p) => p.planId === plan.id);
          const fee = override ? override.feePaise : plan.baseFeePaise;
          if (fee > 0) candidateFees.push(fee);
        }
        const startingPricePaise =
          candidateFees.length > 0 ? Math.min(...candidateFees) : null;

        return {
          id: hall.id,
          code: hall.code,
          name: hall.name,
          description: hall.description,
          genderEligibility: hall.genderEligibility,
          totalCapacity: totalSeats,
          availableSeats,
          bookedSeats,
          temporarilyReservedSeats,
          maintenanceSeats,
          openingHours: hall.openingHours,
          isUnderMaintenance: hall.isUnderMaintenance,
          maintenanceNote: hall.maintenanceNote,
          supportsTimeSlots: hall.supportsTimeSlots,
          allowSharedSlotBooking: hall.allowSharedSlotBooking,
          photoUrl,
          fallbackImageKey: hall.fallbackImageKey,
          facilities: hall.facilities,
          timeSlots: hall.hallTimeSlots
            .filter((hts) => hts.timeSlot.isActive)
            .map((hts) => hts.timeSlot),
          startingPricePaise,
          eligible: eligibility.eligible,
          ineligibleReason: eligibility.reason ?? null,
        };
      }),
    );

    return res.json({
      success: true,
      eligibility: {
        profileComplete,
        completionPercentage:
          student?.studentProfile?.completionPercentage ?? 0,
        missingFields,
        gender: student?.studentProfile?.gender ?? null,
      },
      halls: hallsPayload,
      plans: activePlans.filter((p) => p.baseFeePaise > 0),
    });
  } catch (err) {
    console.error('[Booking Halls] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load study halls.',
    });
  }
});

bookingRouter.get('/halls/:hallId/seats', async (req, res) => {
  try {
    const hallId = req.params.hallId;
    const today = parseCalendarDate(getKolkataTodayIso());
    const startDate =
      typeof req.query.startDate === 'string' && req.query.startDate
        ? parseCalendarDate(req.query.startDate)
        : today;

    let endDate = startDate;
    if (
      typeof req.query.endMonth === 'string' &&
      /^\d{4}-\d{2}$/.test(req.query.endMonth)
    ) {
      try {
        endDate = parseCalendarDate(getLastDayOfMonthIso(req.query.endMonth));
      } catch {
        endDate = startDate;
      }
    } else if (typeof req.query.planId === 'string' && req.query.planId) {
      const plan = await prisma.membershipPlan.findUnique({
        where: { id: req.query.planId },
      });
      if (plan) {
        endDate = calculateMembershipEndDate(
          startDate,
          plan.durationValue,
          plan.durationUnit,
        );
      }
    }

    const timeSlotId =
      typeof req.query.timeSlotId === 'string' ? req.query.timeSlotId : '';
    const requestedSlot = timeSlotId
      ? await prisma.studyTimeSlot.findUnique({ where: { id: timeSlotId } })
      : null;

    const hall = await prisma.hall.findUnique({
      where: { id: hallId },
      include: {
        seatLayout: true,
        seats: {
          where: { isActive: true },
          orderBy: [{ rowIndex: 'asc' }, { colIndex: 'asc' }],
        },
        hallTimeSlots: {
          where: { isActive: true },
          include: { timeSlot: true },
        },
      },
    });

    if (!hall || !hall.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Study hall not found.',
      });
    }

    const now = new Date();
    const reservations = await prisma.seatReservation.findMany({
      where: {
        hallId,
        status: 'ACTIVE',
        startDate: { lte: endDate },
        endDate: { gte: startDate },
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
          select: { isFullDay: true, startTime: true, endTime: true },
        },
        booking: {
          select: { studentId: true },
        },
      },
    });

    const currentUserId = req.authUser!.id;
    const seats = hall.seats.map((seat) => {
      if (seat.status === 'MAINTENANCE' || hall.isUnderMaintenance) {
        return {
          ...seat,
          availabilityStatus: 'MAINTENANCE' as const,
          isMySeat: false,
        };
      }

      const seatResvs = reservations.filter((r) => r.seatId === seat.id);
      const relevant = seatResvs.filter((r) => {
        if (!requestedSlot || !hall.allowSharedSlotBooking || requestedSlot.isFullDay) {
          return true;
        }
        return doTimeSlotsOverlap(requestedSlot, r.timeSlot);
      });

      const isMySeat = relevant.some(
        (r) => r.booking?.studentId === currentUserId,
      );

      if (relevant.some((r) => r.kind === 'CONFIRMED')) {
        return {
          ...seat,
          availabilityStatus: 'CONFIRMED' as const,
          isMySeat,
        };
      }
      if (relevant.length > 0) {
        return {
          ...seat,
          availabilityStatus: 'TEMP_RESERVED' as const,
          isMySeat,
        };
      }
      return {
        ...seat,
        availabilityStatus: 'AVAILABLE' as const,
        isMySeat: false,
      };
    });

    return res.json({
      success: true,
      hall: {
        id: hall.id,
        code: hall.code,
        name: hall.name,
        genderEligibility: hall.genderEligibility,
        supportsTimeSlots: hall.supportsTimeSlots,
        allowSharedSlotBooking: hall.allowSharedSlotBooking,
        isUnderMaintenance: hall.isUnderMaintenance,
        seatLayout: hall.seatLayout
          ? {
              ...hall.seatLayout,
              aisleAfterCols: JSON.parse(
                hall.seatLayout.aisleAfterCols || '[]',
              ) as number[],
            }
          : null,
        timeSlots: hall.hallTimeSlots
          .filter((h) => h.timeSlot.isActive)
          .map((h) => h.timeSlot),
      },
      startDate: startDate.toISOString().slice(0, 10),
      endDate: endDate.toISOString().slice(0, 10),
      seats,
    });
  } catch (err) {
    console.error('[Booking Seats] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load seat map.',
    });
  }
});

async function resolveMonthlyBasePlanId(
  requestedPlanId?: string,
): Promise<string> {
  if (requestedPlanId) return requestedPlanId;
  const monthlyPlan = await prisma.membershipPlan.findFirst({
    where: {
      isActive: true,
      durationUnit: 'MONTHS',
      durationValue: 1,
      baseFeePaise: { gt: 0 },
    },
    orderBy: { displayOrder: 'asc' },
  });
  if (monthlyPlan) return monthlyPlan.id;
  const fallback = await prisma.membershipPlan.findFirst({
    where: { isActive: true, baseFeePaise: { gt: 0 } },
    orderBy: { displayOrder: 'asc' },
  });
  if (!fallback) {
    throw new Error('No active membership plan configured.');
  }
  return fallback.id;
}

const previewSchema = z
  .object({
    hallId: z.string().min(1),
    seatId: z.string().min(1),
    timeSlotId: z.string().min(1),
    planId: z.string().min(1).optional(),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    endMonth: z.string().regex(/^\d{4}-\d{2}$/).optional(),
    admissionType: z.enum(['OLD_ADMISSION', 'NEW_ADMISSION']),
    carryForwardDeposit: z.boolean().optional().default(false),
  })
  .refine((d) => Boolean(d.endMonth || d.planId), {
    message: 'Please select a Membership End Month or Plan.',
  });

bookingRouter.post('/preview', async (req, res) => {
  const parsed = previewSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message:
        'Please select hall, seat, time slot, admission type, start date, and end month.',
    });
  }

  try {
    const userId = req.authUser!.id;
    const {
      hallId,
      timeSlotId,
      planId: rawPlanId,
      startDate: startStr,
      endMonth,
      admissionType,
      carryForwardDeposit,
    } = parsed.data;
    const planId = await resolveMonthlyBasePlanId(rawPlanId);

    const student = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        studentProfile: true,
        documents: { select: { kind: true } },
      },
    });
    if (!student?.studentProfile?.isComplete) {
      return res.status(400).json({
        success: false,
        message: 'Please complete your profile 100% before booking a seat.',
        completionPercentage:
          student?.studentProfile?.completionPercentage ?? 0,
        missingFields: getMissingProfileFields(
          student?.studentProfile ?? null,
          student?.documents ?? [],
        ),
      });
    }

    let carryForwardPaise = 0;

    if (carryForwardDeposit) {
      const activeMembership = await prisma.membership.findFirst({
        where: {
          userId,
          status: { in: ['ACTIVE', 'EXPIRING_SOON'] },
          depositPaise: { gt: 0 },
        },
        orderBy: { endDate: 'desc' },
      });
      carryForwardPaise = activeMembership?.depositPaise ?? 0;
    }

    const pricing = await resolvePlanPricing({
      planId,
      hallId,
      timeSlotId,
      carryForwardDepositPaise: carryForwardPaise,
      admissionType,
      studentId: userId,
    });

    const rangeBilling = endMonth
      ? computeCalendarMonthRangeBilling({
          startDateIso: startStr,
          endMonth,
          monthlyFeePaise: pricing.baseFeePaise,
          depositPaise: pricing.depositPaise,
          discountPaise: pricing.discountPaise,
        })
      : null;

    const billing = rangeBilling
      ? {
          startDate: rangeBilling.startDate,
          planStartDate: rangeBilling.planStartDate,
          endDate: rangeBilling.endDate,
          extraDays: rangeBilling.extraDays,
          extraDayRatePaise: rangeBilling.extraDayRatePaise,
          extraChargesPaise: rangeBilling.extraChargesPaise,
          baseFeePaise: rangeBilling.baseFeePaise,
          depositPaise: rangeBilling.depositPaise,
          discountPaise: rangeBilling.discountPaise,
          totalPayablePaise: rangeBilling.totalPayablePaise,
        }
      : computeCalendarBilling({
          startDateIso: startStr,
          durationValue: pricing.plan.durationValue,
          durationUnit: pricing.plan.durationUnit,
          baseFeePaise: pricing.baseFeePaise,
          depositPaise: pricing.depositPaise,
          discountPaise: pricing.discountPaise,
        });
    const today = parseCalendarDate(getKolkataTodayIso());
    const endDate = parseCalendarDate(billing.endDate);
    if (endDate < today) {
      return res.status(400).json({
        success: false,
        message:
          'The selected membership period has already expired. Please select a more recent start date or later end month.',
      });
    }

    const depositVerificationStatus = pricing.isDepositExempted
      ? 'EXEMPTED'
      : admissionType === 'OLD_ADMISSION'
        ? pricing.heldDepositPaise > 0
          ? 'VERIFIED'
          : 'PENDING'
        : 'NOT_APPLICABLE';

    const qrUrl =
      pricing.settings?.qrStorageKey && pricing.settings?.qrMimeType
        ? await getSignedObjectUrl(
            pricing.settings.qrStorageKey,
            pricing.settings.qrMimeType,
            600,
          )
        : null;

    return res.json({
      success: true,
      summary: {
        startDate: billing.startDate,
        planStartDate: billing.planStartDate,
        endMonth: rangeBilling?.endMonth ?? billing.endDate.slice(0, 7),
        endDate: billing.endDate,
        totalDays: rangeBilling?.totalDays ?? undefined,
        fullMonths: rangeBilling?.fullMonths ?? pricing.plan.durationValue,
        monthlyFeePaise: rangeBilling?.monthlyFeePaise ?? pricing.baseFeePaise,
        totalMembershipFeePaise:
          rangeBilling?.totalMembershipFeePaise ??
          billing.baseFeePaise + billing.extraChargesPaise,
        monthBreakdown: rangeBilling?.monthBreakdown ?? [],
        durationValue: rangeBilling?.fullMonths ?? pricing.plan.durationValue,
        durationUnit: pricing.plan.durationUnit,
        planName: rangeBilling
          ? `Calendar Membership (${rangeBilling.totalDays} days)`
          : pricing.plan.name,
        admissionType,
        depositVerificationStatus,
        extraDays: billing.extraDays,
        extraDayRatePaise: billing.extraDayRatePaise,
        extraChargesPaise: billing.extraChargesPaise,
        baseFeePaise: billing.baseFeePaise,
        depositPaise: billing.depositPaise,
        carryForwardAppliedPaise: pricing.carryForwardAppliedPaise,
        discountPaise: billing.discountPaise,
        totalPayablePaise: billing.totalPayablePaise,
        paymentSettings: {
          recipientName: pricing.settings?.recipientName || 'Sankalp Library',
          upiId: pricing.settings?.upiId || '',
          instructions: pricing.settings?.instructions || '',
          supportContact: pricing.settings?.supportContact || '+91 7755999944',
          checkoutHoldMinutes: pricing.settings?.checkoutHoldMinutes ?? 15,
          cancellationPolicy: pricing.settings?.cancellationPolicy || '',
          depositPolicy: pricing.settings?.depositPolicy || '',
          qrUrl,
        },
      },
    });
  } catch (err) {
    return res.status(400).json({
      success: false,
      message:
        err instanceof Error ? err.message : 'Unable to calculate pricing.',
    });
  }
});

const holdSchema = previewSchema.extend({
  idempotencyKey: z.string().min(8).max(100).optional(),
});

bookingRouter.post('/hold', async (req, res) => {
  const parsed = holdSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: 'Please provide complete booking details.',
    });
  }

  const userId = req.authUser!.id;
  const {
    hallId,
    seatId,
    timeSlotId,
    planId: rawPlanId,
    startDate: startStr,
    endMonth,
    admissionType,
    carryForwardDeposit,
    idempotencyKey,
  } = parsed.data;

  try {
    const planId = await resolveMonthlyBasePlanId(rawPlanId);
    if (idempotencyKey) {
      const existing = await prisma.booking.findUnique({
        where: { idempotencyKey },
        include: { hall: true, seat: true, timeSlot: true, plan: true },
      });
      if (existing && existing.studentId === userId) {
        return res.status(200).json({ success: true, booking: existing });
      }
    }

    const student = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        studentProfile: true,
        documents: { select: { kind: true } },
      },
    });

    if (!student?.studentProfile?.isComplete) {
      return res.status(400).json({
        success: false,
        message:
          'Please complete your Student Profile (including photograph and identity document) before booking a seat.',
        missingFields: getMissingProfileFields(
          student?.studentProfile ?? null,
          student?.documents ?? [],
        ),
      });
    }

    const hall = await prisma.hall.findUnique({ where: { id: hallId } });
    if (!hall) {
      return res.status(404).json({
        success: false,
        message: 'Study hall not found.',
      });
    }

    const eligibility = checkGenderEligibility(
      student.studentProfile.gender,
      hall.genderEligibility,
    );
    if (!eligibility.eligible) {
      return res.status(403).json({
        success: false,
        message: eligibility.reason,
      });
    }

    const startDate = parseCalendarDate(startStr);
    const today = parseCalendarDate(getKolkataTodayIso());
    const settings = await prisma.paymentSettings.findUnique({
      where: { id: 'default' },
    });
    const maxAdvanceDays = settings?.maxAdvanceBookingDays ?? 30;
    const maxStart = new Date(
      today.getTime() + maxAdvanceDays * 24 * 60 * 60 * 1000,
    );
    if (startDate > maxStart) {
      return res.status(400).json({
        success: false,
        message: `Start date cannot be more than ${maxAdvanceDays} days in advance.`,
      });
    }

    let carryForwardPaise = 0;
    if (carryForwardDeposit) {
      const activeMembership = await prisma.membership.findFirst({
        where: {
          userId,
          status: { in: ['ACTIVE', 'EXPIRING_SOON'] },
          depositPaise: { gt: 0 },
        },
        orderBy: { endDate: 'desc' },
      });
      carryForwardPaise = activeMembership?.depositPaise ?? 0;
    }

    const pricing = await resolvePlanPricing({
      planId,
      hallId,
      timeSlotId,
      carryForwardDepositPaise: carryForwardPaise,
      admissionType,
      studentId: userId,
    });

    const holdDepositStatus = pricing.isDepositExempted
      ? 'EXEMPTED'
      : admissionType === 'OLD_ADMISSION'
        ? pricing.heldDepositPaise > 0
          ? 'VERIFIED'
          : 'PENDING'
        : 'NOT_APPLICABLE';

    const holdRangeBilling = endMonth
      ? computeCalendarMonthRangeBilling({
          startDateIso: startStr,
          endMonth,
          monthlyFeePaise: pricing.baseFeePaise,
          depositPaise: pricing.depositPaise,
          discountPaise: pricing.discountPaise,
        })
      : null;

    const holdBilling = holdRangeBilling
      ? {
          startDate: holdRangeBilling.startDate,
          planStartDate: holdRangeBilling.planStartDate,
          endDate: holdRangeBilling.endDate,
          extraDays: holdRangeBilling.extraDays,
          extraDayRatePaise: holdRangeBilling.extraDayRatePaise,
          extraChargesPaise: holdRangeBilling.extraChargesPaise,
          baseFeePaise: holdRangeBilling.baseFeePaise,
          depositPaise: holdRangeBilling.depositPaise,
          discountPaise: holdRangeBilling.discountPaise,
          totalPayablePaise: holdRangeBilling.totalPayablePaise,
        }
      : computeCalendarBilling({
          startDateIso: startStr,
          durationValue: pricing.plan.durationValue,
          durationUnit: pricing.plan.durationUnit,
          baseFeePaise: pricing.baseFeePaise,
          depositPaise: pricing.depositPaise,
          discountPaise: pricing.discountPaise,
        });

    const billing = holdBilling;
    const depositVerificationStatus = holdDepositStatus;
    const endDate = parseCalendarDate(billing.endDate);
    if (endDate < today) {
      return res.status(400).json({
        success: false,
        message:
          'The selected membership period has already expired. Please select a more recent start date.',
      });
    }

    const holdMinutes = settings?.checkoutHoldMinutes ?? 15;
    const holdExpiresAt = new Date(Date.now() + holdMinutes * 60 * 1000);

    const booking = await prisma.$transaction(async (tx) => {
      await lockAndVerifySeatAvailability(tx, {
        seatId,
        hallId,
        timeSlotId,
        startDate,
        endDate,
      });

      const bookingCode = await generateBookingCode(tx);

      const created = await tx.booking.create({
        data: {
          bookingCode,
          idempotencyKey: idempotencyKey ?? null,
          studentId: userId,
          hallId,
          seatId,
          timeSlotId,
          planId,
          startDate,
          endDate,
          bookingStatus: 'CHECKOUT_HOLD',
          paymentStatus: 'UNPAID',
          baseFeePaise: billing.baseFeePaise,
          depositPaise: billing.depositPaise,
          discountPaise: billing.discountPaise,
          extraChargesPaise: billing.extraChargesPaise,
          totalPayablePaise: billing.totalPayablePaise,
          admissionType,
          depositVerificationStatus,
          verifiedDepositPaise:
            depositVerificationStatus === 'VERIFIED'
              ? pricing.heldDepositPaise
              : 0,
          holdExpiresAt,
          pricingSnapshot: {
            planName: holdRangeBilling
              ? `Calendar Membership (${holdRangeBilling.totalDays} days)`
              : pricing.plan.name,
            durationValue:
              holdRangeBilling?.fullMonths ?? pricing.plan.durationValue,
            durationUnit: pricing.plan.durationUnit,
            endMonth: holdRangeBilling?.endMonth ?? billing.endDate.slice(0, 7),
            totalDays: holdRangeBilling?.totalDays ?? null,
            fullMonths:
              holdRangeBilling?.fullMonths ?? pricing.plan.durationValue,
            monthlyFeePaise:
              holdRangeBilling?.monthlyFeePaise ?? pricing.baseFeePaise,
            totalMembershipFeePaise:
              holdRangeBilling?.totalMembershipFeePaise ??
              billing.baseFeePaise + billing.extraChargesPaise,
            monthBreakdown: holdRangeBilling?.monthBreakdown ?? [],
            admissionType,
            depositVerificationStatus,
            planStartDate: billing.planStartDate,
            extraDays: billing.extraDays,
            extraDayRatePaise: billing.extraDayRatePaise,
            extraChargesPaise: billing.extraChargesPaise,
            baseFeePaise: billing.baseFeePaise,
            depositPaise: billing.depositPaise,
            carryForwardAppliedPaise: pricing.carryForwardAppliedPaise,
            discountPaise: billing.discountPaise,
            totalPayablePaise: billing.totalPayablePaise,
          },
        },
        include: {
          hall: true,
          seat: true,
          timeSlot: true,
          plan: true,
        },
      });

      try {
        await tx.seatReservation.create({
          data: {
            bookingId: created.id,
            hallId,
            seatId,
            timeSlotId,
            startDate,
            endDate,
            kind: 'CHECKOUT_HOLD',
            status: 'ACTIVE',
            expiresAt: holdExpiresAt,
          },
        });
      } catch (err) {
        await tx.booking.delete({ where: { id: created.id } }).catch(() => {});
        throw new Error(
          'This seat is no longer available for your selected dates. Please select another available seat.',
          { cause: err },
        );
      }

      return created;
    });

    await createNotification({
      userId,
      title: 'Temporary Seat Reservation Created',
      message: `${booking.hall.name}, Seat ${booking.seat.seatNumber} (${booking.bookingCode}) is held for ${holdMinutes} minutes for ${booking.startDate.toISOString().slice(0, 10)} to ${booking.endDate.toISOString().slice(0, 10)}. Total payable: ${formatInr(booking.totalPayablePaise)}.`,
      type: 'CHECKOUT_HOLD',
      linkUrl: '/student/bookings',
      bookingId: booking.id,
      eventKey: `hold:${booking.id}`,
    });

    await notifyActiveAdmins({
      title: carryForwardDeposit
        ? 'Membership Renewal Reservation Initiated'
        : 'New Seat Reservation Created',
      message: `${student.fullName} reserved ${booking.hall.name}, Seat ${booking.seat.seatNumber} (${booking.bookingCode}) for ${booking.startDate.toISOString().slice(0, 10)} to ${booking.endDate.toISOString().slice(0, 10)}.`,
      type: carryForwardDeposit ? 'RENEWAL_REQUESTED' : 'NEW_BOOKING',
      linkUrl: `/admin/bookings/${booking.id}`,
      bookingId: booking.id,
      eventKey: `admin-hold:${booking.id}`,
      requiredPermission: 'manageBookings',
    });

    return res.status(201).json({ success: true, booking });
  } catch (err) {
    console.error('[Booking Hold] Error:', err);
    const rawMsg = err instanceof Error ? err.message : '';
    const isSafeBusinessMsg =
      rawMsg.startsWith('This seat') ||
      rawMsg.startsWith('This study hall') ||
      rawMsg.startsWith('Selected seat') ||
      rawMsg.startsWith('Selected study time slot') ||
      rawMsg.startsWith('Selected membership plan') ||
      rawMsg.startsWith('Membership fee has not');

    return res.status(isSafeBusinessMsg ? 409 : 500).json({
      success: false,
      message: isSafeBusinessMsg
        ? rawMsg
        : 'Unable to reserve this seat right now. Please try again.',
    });
  }
});

bookingRouter.post(
  '/:bookingId/payment-proof',
  proofUpload.single('file'),
  async (req, res) => {
    try {
      const userId = req.authUser!.id;
      const booking = await prisma.booking.findFirst({
        where: { id: String(req.params.bookingId), studentId: userId },
        include: { seat: true, hall: true },
      });

      if (!booking) {
        return res.status(404).json({
          success: false,
          message: 'Booking not found.',
        });
      }

      const canResubmitRejected =
        booking.bookingStatus === 'CANCELLED' &&
        booking.paymentStatus === 'REJECTED';

      const canSubmitOutstandingDeposit =
        booking.admissionType === 'OLD_ADMISSION' &&
        booking.depositVerificationStatus === 'REJECTED';

      if (
        !canResubmitRejected &&
        !canSubmitOutstandingDeposit &&
        ![
          'CHECKOUT_HOLD',
          'EXPIRED',
          'ADDITIONAL_INFO_REQUIRED',
          'REJECTED',
        ].includes(booking.bookingStatus)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Payment proof cannot be submitted for this booking status.',
        });
      }

      const file = req.file;
      if (!file) {
        return res.status(400).json({
          success: false,
          message: 'Please upload your payment screenshot or PDF receipt.',
        });
      }

      const ext = PROOF_MIME_EXT[file.mimetype];
      if (!ext || !validateMagicBytes(file.buffer, file.mimetype)) {
        return res.status(400).json({
          success: false,
          message:
            'Payment proof must be a valid JPG, PNG, WebP, or PDF file (max 5 MB).',
        });
      }

      const method = req.body?.paymentMethod === 'CASH' ? 'CASH' : 'UPI_QR';
      const rawTxnRef = stripControlChars(
        String(req.body?.transactionRef || ''),
      );
      const rawCashReceiptNo = stripControlChars(
        String(req.body?.receiptNumber || req.body?.cashReceiptNo || ''),
      );

      let transactionRef: string | null = null;
      let cashReceiptNo: string | null = null;

      if (method === 'CASH') {
        if (rawCashReceiptNo.length < 2) {
          return res.status(400).json({
            success: false,
            message: 'Please enter the official cash payment receipt number.',
          });
        }
        cashReceiptNo = rawCashReceiptNo.slice(0, 80);
      } else if (rawTxnRef.length > 0) {
        if (
          rawTxnRef.length < 6 ||
          rawTxnRef.length > 120 ||
          !/^[A-Za-z0-9._:/-]+$/.test(rawTxnRef)
        ) {
          return res.status(400).json({
            success: false,
            message:
              'Please enter a valid UPI transaction ID / UTR reference (6–120 characters), or leave it blank.',
          });
        }
        transactionRef = rawTxnRef;
        // Prevent duplicate transaction reference across bookings
        const existingTxn = await prisma.payment.findUnique({
          where: { transactionRef },
        });
        if (existingTxn && existingTxn.bookingId !== booking.id) {
          return res.status(409).json({
            success: false,
            message:
              'This transaction reference has already been submitted for another booking.',
          });
        }
      } else {
        transactionRef = null;
      }

      const amountRupees = Number(req.body?.amountPaid || 0);
      const amountPaise = Math.round(amountRupees * 100);
      if (!Number.isFinite(amountPaise) || amountPaise <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Please enter a valid paid amount in INR.',
        });
      }

      const paymentDateStr = String(req.body?.paymentDate || '');
      const paymentDate = paymentDateStr
        ? new Date(paymentDateStr)
        : new Date();
      const remarks = req.body?.remarks
        ? stripControlChars(String(req.body.remarks)).slice(0, 300)
        : null;

      const storageKey = await storePrivateObject({
        userId,
        kind: 'PAYMENT_PROOF',
        buffer: file.buffer,
        mimeType: file.mimetype,
        extension: ext,
      });

      const settings = await prisma.paymentSettings.findUnique({
        where: { id: 'default' },
      });
      const reviewHours = settings?.reviewExtensionHours ?? 48;
      const extendedUntil = new Date(Date.now() + reviewHours * 60 * 60 * 1000);

      const priorRejectedCount = await prisma.payment.count({
        where: { bookingId: booking.id, status: 'REJECTED' },
      });
      const isResubmission = priorRejectedCount > 0;

      let createdPaymentId: string | undefined;
      await prisma.$transaction(async (tx) => {
        const activeRes = await tx.seatReservation.findFirst({
          where: { bookingId: booking.id, status: 'ACTIVE' },
        });

        if (!activeRes) {
          await lockAndVerifySeatAvailability(tx, {
            seatId: booking.seatId,
            hallId: booking.hallId,
            timeSlotId: booking.timeSlotId,
            startDate: booking.startDate,
            endDate: booking.endDate,
            excludeBookingId: booking.id,
          });
          await tx.seatReservation.create({
            data: {
              bookingId: booking.id,
              hallId: booking.hallId,
              seatId: booking.seatId,
              timeSlotId: booking.timeSlotId,
              startDate: booking.startDate,
              endDate: booking.endDate,
              kind: 'CHECKOUT_HOLD',
              status: 'ACTIVE',
              expiresAt: extendedUntil,
            },
          });
        } else {
          await tx.seatReservation.updateMany({
            where: { bookingId: booking.id, status: 'ACTIVE' },
            data: { expiresAt: extendedUntil },
          });
        }

        const payment = await tx.payment.create({
          data: {
            bookingId: booking.id,
            userId,
            amountPaise,
            method,
            transactionRef,
            cashReceiptNo,
            isResubmission,
            paymentDate: Number.isNaN(paymentDate.getTime())
              ? new Date()
              : paymentDate,
            status: 'PROOF_SUBMITTED',
            remarks,
          },
        });
        createdPaymentId = payment.id;

        await tx.paymentProof.create({
          data: {
            paymentId: payment.id,
            bookingId: booking.id,
            userId,
            storageKey,
            originalName: stripControlChars(file.originalname).slice(0, 150),
            mimeType: file.mimetype,
            sizeBytes: file.size,
            remarks,
          },
        });

        await tx.booking.update({
          where: { id: booking.id },
          data: {
            bookingStatus: 'PAYMENT_UNDER_REVIEW',
            paymentStatus: 'PROOF_SUBMITTED',
            holdExpiresAt: extendedUntil,
            cancelledAt: null,
            cancellationReason: null,
          },
        });
      });

      const snap = booking.pricingSnapshot as Record<string, unknown> | null;
      const isRenewal = Boolean(snap?.isRenewal);
      const refLabel =
        method === 'CASH'
          ? `Receipt: ${cashReceiptNo}`
          : transactionRef
            ? `UTR: ${transactionRef}`
            : 'UTR: Not Provided';
      const amountDisplay = `₹${(amountPaise / 100).toLocaleString('en-IN')}`;

      await createNotification({
        userId,
        title: 'Payment Submitted — Awaiting Verification',
        message: `${method === 'CASH' ? 'Cash' : 'UPI'} payment proof of ${amountDisplay} (${refLabel}) for ${booking.hall.name}, Seat ${booking.seat.seatNumber} (${booking.bookingCode}) is awaiting Admin verification.`,
        type: 'PAYMENT_PROOF_SUBMITTED',
        linkUrl: '/student/payments',
        bookingId: booking.id,
        paymentId: createdPaymentId,
        eventKey: `proof-submitted:${createdPaymentId}`,
      });

      const adminTitle = isResubmission
        ? 'Corrected Payment Proof Resubmitted'
        : isRenewal
          ? 'New Membership Renewal Payment Submitted'
          : method === 'CASH'
            ? 'New Cash Payment Submitted'
            : 'New UPI Payment Submitted';

      await notifyActiveAdmins({
        title: adminTitle,
        message: `${method === 'CASH' ? 'Cash' : 'UPI'} payment proof of ${amountDisplay} (${refLabel}) submitted for ${booking.hall.name}, Seat ${booking.seat.seatNumber} (${booking.bookingCode}).`,
        type: 'NEW_PAYMENT_PROOF',
        linkUrl: `/admin/payment-approvals/${createdPaymentId}`,
        bookingId: booking.id,
        paymentId: createdPaymentId,
        eventKey: `admin-proof:${createdPaymentId}`,
        requiredPermission: 'verifyPayments',
      });

      return res.status(200).json({
        success: true,
        payment: { id: createdPaymentId, method },
        message:
          'Your payment proof has been submitted successfully. Your cabin is temporarily reserved and will be confirmed after Admin verification.',
      });
    } catch (err) {
      console.error('[Submit Payment Proof] Error:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to submit payment proof. Please try again.',
      });
    }
  },
);

bookingRouter.get('/active-hold', async (req, res) => {
  try {
    const userId = req.authUser!.id;
    const now = new Date();
    const hold = await prisma.booking.findFirst({
      where: {
        studentId: userId,
        bookingStatus: 'CHECKOUT_HOLD',
        paymentStatus: 'UNPAID',
        holdExpiresAt: { gt: now },
      },
      orderBy: { createdAt: 'desc' },
      include: {
        hall: true,
        seat: true,
        timeSlot: true,
        plan: true,
      },
    });

    if (!hold) {
      return res.json({ success: true, booking: null, summary: null });
    }

    const settings = await prisma.paymentSettings.findUnique({
      where: { id: 'default' },
    });
    const qrUrl =
      settings?.qrStorageKey && settings?.qrMimeType
        ? await getSignedObjectUrl(
            settings.qrStorageKey,
            settings.qrMimeType,
            600,
          )
        : null;

    const snap =
      (hold.pricingSnapshot as Record<string, unknown> | null) ?? {};

    return res.json({
      success: true,
      booking: hold,
      summary: {
        startDate: hold.startDate.toISOString().slice(0, 10),
        planStartDate:
          typeof snap.planStartDate === 'string'
            ? snap.planStartDate
            : hold.startDate.toISOString().slice(0, 10),
        endDate: hold.endDate.toISOString().slice(0, 10),
        durationValue: hold.plan.durationValue,
        durationUnit: hold.plan.durationUnit,
        planName: hold.plan.name,
        admissionType: hold.admissionType,
        depositVerificationStatus: hold.depositVerificationStatus,
        extraDays: typeof snap.extraDays === 'number' ? snap.extraDays : 0,
        extraDayRatePaise:
          typeof snap.extraDayRatePaise === 'number'
            ? snap.extraDayRatePaise
            : 2333,
        extraChargesPaise: hold.extraChargesPaise,
        baseFeePaise: hold.baseFeePaise,
        depositPaise: hold.depositPaise,
        carryForwardAppliedPaise:
          typeof snap.carryForwardAppliedPaise === 'number'
            ? snap.carryForwardAppliedPaise
            : 0,
        discountPaise: hold.discountPaise,
        totalPayablePaise: hold.totalPayablePaise,
        paymentSettings: {
          recipientName: settings?.recipientName || 'Sankalp Abhyasika',
          upiId: settings?.upiId || '',
          instructions: settings?.instructions || '',
          supportContact: settings?.supportContact || '+91 7755999944',
          checkoutHoldMinutes: settings?.checkoutHoldMinutes ?? 15,
          cancellationPolicy: settings?.cancellationPolicy || '',
          depositPolicy: settings?.depositPolicy || '',
          qrUrl,
        },
      },
    });
  } catch (err) {
    console.error('[Booking Active Hold] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Unable to check active checkout session.',
    });
  }
});

bookingRouter.get('/my', async (req, res) => {
  try {
    const userId = req.authUser!.id;
    const bookings = await prisma.booking.findMany({
      where: { studentId: userId },
      orderBy: { createdAt: 'desc' },
      include: {
        hall: {
          select: {
            id: true,
            code: true,
            name: true,
            totalCapacity: true,
            displayOrder: true,
          },
        },
        seat: { select: { id: true, seatNumber: true, rowIndex: true } },
        timeSlot: true,
        plan: true,
        ticket: true,
        payments: {
          orderBy: { createdAt: 'desc' },
          include: { proofs: true },
        },
        cancellationRequests: {
          orderBy: { requestedAt: 'desc' },
        },
      },
    });
    return res
      .set('Cache-Control', 'no-store, no-cache, must-revalidate')
      .json({ success: true, bookings });
  } catch (err) {
    console.error('[My Bookings] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load your bookings.',
    });
  }
});

bookingRouter.get('/my-membership', async (req, res) => {
  try {
    const userId = req.authUser!.id;
    const todayIso = getKolkataTodayIso();
    const [memberships, deposits, pendingRenewals] = await Promise.all([
      prisma.membership.findMany({
        where: { userId },
        orderBy: { startDate: 'desc' },
        include: {
          hall: {
            select: { id: true, code: true, name: true, displayOrder: true },
          },
          seat: { select: { id: true, seatNumber: true, rowIndex: true } },
          timeSlot: true,
          plan: true,
          booking: {
            select: {
              id: true,
              bookingCode: true,
              bookingStatus: true,
              totalPayablePaise: true,
              paidPaise: true,
              cancellationRequests: {
                orderBy: { requestedAt: 'desc' },
              },
            },
          },
        },
      }),
      prisma.depositTransaction.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.booking.findMany({
        where: {
          studentId: userId,
          bookingStatus: {
            in: [
              'CHECKOUT_HOLD',
              'PAYMENT_UNDER_REVIEW',
              'ADDITIONAL_INFO_REQUIRED',
            ],
          },
        },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          bookingCode: true,
          bookingStatus: true,
          paymentStatus: true,
          startDate: true,
          endDate: true,
          totalPayablePaise: true,
          pricingSnapshot: true,
          hall: { select: { name: true } },
          seat: { select: { seatNumber: true } },
          plan: { select: { name: true } },
        },
      }),
    ]);

    const pendingRenewalBooking =
      pendingRenewals.find((b) => {
        const snap = b.pricingSnapshot as Record<string, unknown> | null;
        return Boolean(snap?.isRenewal);
      }) ?? null;

    const enrichedMemberships = memberships.map((m) => {
      const startIso = m.startDate.toISOString().slice(0, 10);
      const endIso = m.endDate.toISOString().slice(0, 10);
      const startAtIso = `${startIso}T00:00:00+05:30`;
      const expiresAtIso = `${endIso}T23:59:59+05:30`;

      let computedStatus: string = m.status;
      const isCancelled =
        m.status === 'CANCELLED' || m.booking?.bookingStatus === 'CANCELLED';
      if (isCancelled) {
        computedStatus = 'CANCELLED';
      } else if (
        pendingRenewalBooking &&
        (m.status === 'ACTIVE' ||
          m.status === 'EXPIRING_SOON' ||
          m.status === 'UPCOMING')
      ) {
        computedStatus = 'RENEWAL_PENDING';
      } else if (endIso < todayIso || m.status === 'EXPIRED') {
        computedStatus = 'EXPIRED';
      } else if (endIso === todayIso) {
        computedStatus = 'EXPIRING_TODAY';
      }

      return {
        ...m,
        startAtIso,
        expiresAtIso,
        computedStatus,
        hasPendingRenewal: Boolean(pendingRenewalBooking),
      };
    });

    const activeMembership =
      enrichedMemberships.find(
        (m) =>
          ['ACTIVE', 'EXPIRING_SOON', 'UPCOMING'].includes(m.status) &&
          m.booking?.bookingStatus === 'CONFIRMED' &&
          m.endDate.toISOString().slice(0, 10) >= todayIso,
      ) ?? null;

    return res
      .set('Cache-Control', 'no-store, no-cache, must-revalidate')
      .json({
        success: true,
        serverNow: new Date().toISOString(),
        todayIst: todayIso,
        activeMembership,
        memberships: enrichedMemberships,
        deposits,
        pendingRenewalBooking,
      });
  } catch (err) {
    console.error('[My Membership] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load your membership details.',
    });
  }
});

/**
 * GET /api/booking/renewal-context
 * Returns current/latest membership, seat retention availability, active plans, and payment QR.
 */
bookingRouter.get('/renewal-context', async (req, res) => {
  try {
    const userId = req.authUser!.id;
    const todayIso = getKolkataTodayIso();
    const todayDate = parseCalendarDate(todayIso);

    const [latestMembership, plans, settings, pendingBookings] =
      await Promise.all([
        prisma.membership.findFirst({
          where: { userId, status: { not: 'CANCELLED' } },
          orderBy: { endDate: 'desc' },
          include: {
            hall: {
              include: {
                seats: { where: { isActive: true }, orderBy: { seatNumber: 'asc' } },
              },
            },
            seat: true,
            timeSlot: true,
            plan: true,
          },
        }),
        prisma.membershipPlan.findMany({
          where: { isActive: true, baseFeePaise: { gt: 0 } },
          orderBy: { displayOrder: 'asc' },
        }),
        prisma.paymentSettings.findUnique({ where: { id: 'default' } }),
        prisma.booking.findMany({
          where: {
            studentId: userId,
            bookingStatus: {
              in: [
                'CHECKOUT_HOLD',
                'PAYMENT_UNDER_REVIEW',
                'ADDITIONAL_INFO_REQUIRED',
              ],
            },
          },
          orderBy: { createdAt: 'desc' },
          include: {
            hall: { select: { name: true } },
            seat: { select: { seatNumber: true } },
            plan: { select: { name: true } },
          },
        }),
      ]);

    const pendingRenewal =
      pendingBookings.find((b) => {
        const snap = b.pricingSnapshot as Record<string, unknown> | null;
        return Boolean(snap?.isRenewal);
      }) ?? null;

    const qrUrl =
      settings?.qrStorageKey && settings?.qrMimeType
        ? await getSignedObjectUrl(
            settings.qrStorageKey,
            settings.qrMimeType,
            600,
          )
        : null;

    if (!latestMembership) {
      return res.json({
        success: true,
        serverNow: new Date().toISOString(),
        membership: null,
        plans,
        pendingRenewal,
        paymentSettings: {
          recipientName: settings?.recipientName || 'Sankalp Library',
          upiId: settings?.upiId || '',
          instructions: settings?.instructions || '',
          qrUrl,
        },
      });
    }

    const isExpired = latestMembership.endDate < todayDate;
    const defaultStartDate = isExpired
      ? todayDate
      : new Date(latestMembership.endDate.getTime() + 24 * 60 * 60 * 1000);
    const defaultStartIso = defaultStartDate.toISOString().slice(0, 10);

    // Check if existing cabin is still free for the renewal start date
    const now = new Date();
    const conflictOnCurrentSeat = await prisma.seatReservation.findFirst({
      where: {
        seatId: latestMembership.seatId,
        status: 'ACTIVE',
        bookingId: { not: latestMembership.bookingId },
        startDate: { lte: defaultStartDate },
        endDate: { gte: defaultStartDate },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
    });

    const currentSeatAvailable =
      latestMembership.seat.status === 'AVAILABLE' &&
      latestMembership.seat.isActive &&
      !conflictOnCurrentSeat;

    // Also compute available alternate seats in the same hall
    const hallBusy = await prisma.seatReservation.findMany({
      where: {
        hallId: latestMembership.hallId,
        status: 'ACTIVE',
        startDate: { lte: defaultStartDate },
        endDate: { gte: defaultStartDate },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      select: { seatId: true },
    });
    const busySet = new Set(hallBusy.map((r) => r.seatId));
    const alternateSeats = latestMembership.hall.seats
      .filter((s) => s.status === 'AVAILABLE' && !busySet.has(s.id))
      .map((s) => ({ id: s.id, seatNumber: s.seatNumber }));

    return res.json({
      success: true,
      serverNow: new Date().toISOString(),
      membership: {
        ...latestMembership,
        isExpired,
        defaultStartDate: defaultStartIso,
        currentSeatAvailable,
        alternateSeats,
      },
      plans,
      pendingRenewal,
      paymentSettings: {
        recipientName: settings?.recipientName || 'Sankalp Library',
        upiId: settings?.upiId || '',
        instructions: settings?.instructions || '',
        qrUrl,
      },
    });
  } catch (err) {
    console.error('[Renewal Context] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load renewal details.',
    });
  }
});

const renewSchema = z
  .object({
    membershipId: z.string().min(1),
    planId: z.string().min(1).optional(),
    seatId: z.string().min(1).optional(),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    endMonth: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  })
  .refine((d) => Boolean(d.endMonth || d.planId), {
    message: 'Please select a Membership End Month or Plan.',
  });

bookingRouter.post('/renew/preview', async (req, res) => {
  try {
    const userId = req.authUser!.id;
    const parsed = renewSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ success: false, message: 'Invalid renewal preview input.' });
    }
    const { membershipId, planId: rawPlanId, endMonth } = parsed.data;
    const planId = await resolveMonthlyBasePlanId(rawPlanId);
    const membership = await prisma.membership.findFirst({
      where: { id: membershipId, userId },
    });
    if (!membership) {
      return res
        .status(404)
        .json({ success: false, message: 'Membership not found.' });
    }

    const todayDate = parseCalendarDate(getKolkataTodayIso());
    const startDate = parsed.data.startDate
      ? parseCalendarDate(parsed.data.startDate)
      : membership.endDate < todayDate
        ? todayDate
        : new Date(membership.endDate.getTime() + 24 * 60 * 60 * 1000);

    const pricing = await resolvePlanPricing({
      planId,
      hallId: membership.hallId,
      timeSlotId: membership.timeSlotId,
      carryForwardDepositPaise: membership.depositPaise,
      studentId: userId,
    });

    const startIso = startDate.toISOString().slice(0, 10);
    const rangeBilling = endMonth
      ? computeCalendarMonthRangeBilling({
          startDateIso: startIso,
          endMonth,
          monthlyFeePaise: pricing.baseFeePaise,
          depositPaise: pricing.depositPaise,
          discountPaise: pricing.discountPaise,
        })
      : null;

    const endDate = rangeBilling
      ? parseCalendarDate(rangeBilling.endDate)
      : calculateMembershipEndDate(
          startDate,
          pricing.plan.durationValue,
          pricing.plan.durationUnit,
        );

    return res.json({
      success: true,
      summary: {
        startDate: startIso,
        endMonth: rangeBilling?.endMonth ?? endDate.toISOString().slice(0, 7),
        endDate: endDate.toISOString().slice(0, 10),
        totalDays: rangeBilling?.totalDays ?? undefined,
        extraDays: rangeBilling?.extraDays ?? 0,
        extraDayRatePaise: rangeBilling?.extraDayRatePaise ?? 2333,
        extraChargesPaise: rangeBilling?.extraChargesPaise ?? 0,
        fullMonths: rangeBilling?.fullMonths ?? pricing.plan.durationValue,
        monthlyFeePaise: rangeBilling?.monthlyFeePaise ?? pricing.baseFeePaise,
        totalMembershipFeePaise:
          rangeBilling?.totalMembershipFeePaise ?? pricing.baseFeePaise,
        monthBreakdown: rangeBilling?.monthBreakdown ?? [],
        planName: rangeBilling
          ? `Calendar Membership (${rangeBilling.totalDays} days)`
          : pricing.plan.name,
        baseFeePaise: rangeBilling?.baseFeePaise ?? pricing.baseFeePaise,
        depositPaise: rangeBilling?.depositPaise ?? pricing.depositPaise,
        carryForwardAppliedPaise: pricing.carryForwardAppliedPaise,
        discountPaise: pricing.discountPaise,
        totalPayablePaise:
          rangeBilling?.totalPayablePaise ?? pricing.totalPayablePaise,
      },
    });
  } catch (err) {
    return res.status(400).json({
      success: false,
      message:
        err instanceof Error ? err.message : 'Unable to preview renewal.',
    });
  }
});

bookingRouter.post('/renew', async (req, res) => {
  try {
    const userId = req.authUser!.id;
    const parsed = renewSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ success: false, message: 'Invalid renewal request.' });
    }

    const {
      membershipId,
      planId: rawPlanId,
      seatId: requestedSeatId,
      endMonth,
    } = parsed.data;
    const planId = await resolveMonthlyBasePlanId(rawPlanId);
    const membership = await prisma.membership.findFirst({
      where: { id: membershipId, userId },
      include: { hall: true, seat: true, timeSlot: true, plan: true },
    });
    if (!membership) {
      return res
        .status(404)
        .json({ success: false, message: 'Membership not found.' });
    }

    // Prevent duplicate pending renewal requests
    const existingPending = await prisma.booking.findMany({
      where: {
        studentId: userId,
        bookingStatus: {
          in: [
            'CHECKOUT_HOLD',
            'PAYMENT_UNDER_REVIEW',
            'ADDITIONAL_INFO_REQUIRED',
          ],
        },
      },
    });
    if (
      existingPending.some((b) => {
        const snap = b.pricingSnapshot as Record<string, unknown> | null;
        return Boolean(snap?.isRenewal);
      })
    ) {
      return res.status(409).json({
        success: false,
        message:
          'You already have a pending membership renewal awaiting payment or verification.',
      });
    }

    const todayDate = parseCalendarDate(getKolkataTodayIso());
    const startDate = parsed.data.startDate
      ? parseCalendarDate(parsed.data.startDate)
      : membership.endDate < todayDate
        ? todayDate
        : new Date(membership.endDate.getTime() + 24 * 60 * 60 * 1000);

    const targetSeatId = requestedSeatId || membership.seatId;

    const pricing = await resolvePlanPricing({
      planId,
      hallId: membership.hallId,
      timeSlotId: membership.timeSlotId,
      carryForwardDepositPaise: membership.depositPaise,
      studentId: userId,
    });
    const startIso = startDate.toISOString().slice(0, 10);
    const rangeBilling = endMonth
      ? computeCalendarMonthRangeBilling({
          startDateIso: startIso,
          endMonth,
          monthlyFeePaise: pricing.baseFeePaise,
          depositPaise: pricing.depositPaise,
          discountPaise: pricing.discountPaise,
        })
      : null;
    const endDate = rangeBilling
      ? parseCalendarDate(rangeBilling.endDate)
      : calculateMembershipEndDate(
          startDate,
          pricing.plan.durationValue,
          pricing.plan.durationUnit,
        );

    const settings = await prisma.paymentSettings.findUnique({
      where: { id: 'default' },
    });
    const holdMinutes = settings?.checkoutHoldMinutes ?? 15;
    const holdExpiresAt = new Date(Date.now() + holdMinutes * 60 * 1000);

    const booking = await prisma.$transaction(async (tx) => {
      await lockAndVerifySeatAvailability(tx, {
        seatId: targetSeatId,
        hallId: membership.hallId,
        timeSlotId: membership.timeSlotId,
        startDate,
        endDate,
        excludeBookingId: membership.bookingId,
      });

      const bookingCode = await generateBookingCode(tx);

      const created = await tx.booking.create({
        data: {
          bookingCode,
          studentId: userId,
          hallId: membership.hallId,
          seatId: targetSeatId,
          timeSlotId: membership.timeSlotId,
          planId,
          startDate,
          endDate,
          bookingStatus: 'CHECKOUT_HOLD',
          paymentStatus: 'UNPAID',
          baseFeePaise: rangeBilling?.baseFeePaise ?? pricing.baseFeePaise,
          extraChargesPaise: rangeBilling?.extraChargesPaise ?? 0,
          depositPaise: rangeBilling?.depositPaise ?? pricing.depositPaise,
          discountPaise: pricing.discountPaise,
          totalPayablePaise:
            rangeBilling?.totalPayablePaise ?? pricing.totalPayablePaise,
          holdExpiresAt,
          pricingSnapshot: {
            isRenewal: true,
            renewedFromMembershipId: membership.id,
            previousPlanName: membership.plan.name,
            previousEndDate: membership.endDate.toISOString().slice(0, 10),
            endMonth: rangeBilling?.endMonth ?? endDate.toISOString().slice(0, 7),
            totalDays: rangeBilling?.totalDays ?? null,
            extraDays: rangeBilling?.extraDays ?? 0,
            extraChargesPaise: rangeBilling?.extraChargesPaise ?? 0,
            fullMonths: rangeBilling?.fullMonths ?? pricing.plan.durationValue,
            monthBreakdown: rangeBilling?.monthBreakdown ?? [],
            planName: rangeBilling
              ? `Calendar Membership (${rangeBilling.totalDays} days)`
              : pricing.plan.name,
            baseFeePaise: rangeBilling?.baseFeePaise ?? pricing.baseFeePaise,
            depositPaise: rangeBilling?.depositPaise ?? pricing.depositPaise,
            carryForwardAppliedPaise: pricing.carryForwardAppliedPaise,
            discountPaise: pricing.discountPaise,
            totalPayablePaise:
              rangeBilling?.totalPayablePaise ?? pricing.totalPayablePaise,
          },
        },
        include: { hall: true, seat: true, timeSlot: true, plan: true },
      });

      await tx.seatReservation.create({
        data: {
          bookingId: created.id,
          hallId: membership.hallId,
          seatId: targetSeatId,
          timeSlotId: membership.timeSlotId,
          startDate,
          endDate,
          kind: 'CHECKOUT_HOLD',
          status: 'ACTIVE',
          expiresAt: holdExpiresAt,
        },
      });

      return created;
    });

    await createNotification({
      userId,
      title: 'Renewal Request Initiated',
      message: `Renewal for ${booking.hall.name}, Seat ${booking.seat.seatNumber} (${booking.bookingCode}) is held for ${holdMinutes} minutes. Upload payment proof to complete renewal.`,
      type: 'RENEWAL_REQUESTED',
      linkUrl: '/student/renew',
      bookingId: booking.id,
      eventKey: `renewal-hold:${booking.id}`,
    });

    await notifyActiveAdmins({
      title: 'Membership Renewal Request Submitted',
      message: `${req.authUser!.fullName} initiated membership renewal (${booking.bookingCode}) for ${booking.hall.name}, Seat ${booking.seat.seatNumber}.`,
      type: 'RENEWAL_REQUESTED',
      linkUrl: '/admin/payments',
      bookingId: booking.id,
      eventKey: `admin-renewal:${booking.id}`,
      requiredPermission: 'verifyPayments',
    });

    return res.status(201).json({ success: true, booking });
  } catch (err) {
    return res.status(409).json({
      success: false,
      message:
        err instanceof Error
          ? err.message
          : 'Could not create renewal request.',
    });
  }
});

bookingRouter.get('/my-payments', async (req, res) => {
  try {
    const userId = req.authUser!.id;
    const [payments, refunds] = await Promise.all([
      prisma.payment.findMany({
        where: { userId, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        include: {
          booking: {
            select: {
              id: true,
              bookingCode: true,
              bookingStatus: true,
              paymentStatus: true,
              baseFeePaise: true,
              depositPaise: true,
              discountPaise: true,
              totalPayablePaise: true,
              hall: { select: { name: true } },
              seat: { select: { seatNumber: true } },
              plan: { select: { name: true } },
            },
          },
          proofs: {
            select: { id: true, originalName: true, mimeType: true },
          },
        },
      }),
      prisma.refund.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return res.json({ success: true, payments, refunds });
  } catch (err) {
    console.error('[My Payments] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load payment history.',
    });
  }
});

bookingRouter.post('/:bookingId/cancel', async (req, res) => {
  try {
    const userId = req.authUser!.id;
    const reason = stripControlChars(
      String(req.body?.reason || 'Cancelled by student'),
    ).slice(0, 300);

    const booking = await prisma.booking.findFirst({
      where: { id: String(req.params.bookingId), studentId: userId },
      include: {
        hall: { select: { name: true } },
        seat: { select: { seatNumber: true } },
      },
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found.',
      });
    }

    if (booking.bookingStatus === 'CONFIRMED') {
      return res.status(403).json({
        success: false,
        message:
          'Confirmed seat bookings cannot be cancelled directly. Please submit a cancellation request for Admin approval.',
      });
    }

    if (
      ['CANCELLED', 'REJECTED', 'EXPIRED', 'COMPLETED'].includes(
        booking.bookingStatus,
      )
    ) {
      return res.status(400).json({
        success: false,
        message: 'This booking cannot be cancelled.',
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.booking.update({
        where: { id: booking.id },
        data: {
          bookingStatus: 'CANCELLED',
          cancelledAt: new Date(),
          cancellationReason: reason,
          ...(booking.paidPaise > 0
            ? { paymentStatus: 'REFUND_PENDING' }
            : {}),
        },
      });

      await tx.seatReservation.updateMany({
        where: { bookingId: booking.id, status: 'ACTIVE' },
        data: { status: 'RELEASED', releasedAt: new Date(), remarks: reason },
      });

      await tx.membership.updateMany({
        where: { bookingId: booking.id },
        data: { status: 'CANCELLED' },
      });

      if (booking.paidPaise > 0) {
        await tx.refund.create({
          data: {
            bookingId: booking.id,
            userId,
            requestedAmountPaise: booking.paidPaise,
            status: 'REQUESTED',
            reason,
          },
        });
      }
    });

    await createNotification({
      userId,
      title: 'Booking Cancelled',
      message: `Your booking ${booking.bookingCode} for ${booking.hall.name}, Seat ${booking.seat.seatNumber} has been cancelled (${reason}).`,
      type: 'BOOKING_CANCELLED',
      linkUrl: '/student/bookings',
      bookingId: booking.id,
      eventKey: `booking-cancelled:${booking.id}`,
    });

    await notifyActiveAdmins({
      title:
        booking.paidPaise > 0
          ? 'Cancellation & Refund Request'
          : 'Booking Cancelled by Student',
      message: `Booking ${booking.bookingCode} (${booking.hall.name}, Seat ${booking.seat.seatNumber}) was cancelled: ${reason}.`,
      type: 'CANCELLATION_REQUEST',
      linkUrl:
        booking.paidPaise > 0
          ? '/admin/payments'
          : `/admin/bookings/${booking.id}`,
      bookingId: booking.id,
      eventKey: `admin-cancelled:${booking.id}`,
      requiredPermission:
        booking.paidPaise > 0 ? 'processRefunds' : 'manageBookings',
    });

    return res.json({
      success: true,
      message: 'Booking cancelled successfully.',
    });
  } catch (err) {
    console.error('[Cancel Booking] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to cancel booking.',
    });
  }
});

bookingRouter.post('/:bookingId/cancellation-request', async (req, res) => {
  try {
    const userId = req.authUser!.id;
    const reason = stripControlChars(
      String(req.body?.reason ?? ''),
    ).trim();

    if (reason.length < 5 || reason.length > 500) {
      return res.status(400).json({
        success: false,
        message:
          'Please provide a clear cancellation reason (between 5 and 500 characters).',
      });
    }

    const booking = await prisma.booking.findFirst({
      where: { id: String(req.params.bookingId), studentId: userId },
      include: {
        hall: { select: { id: true, code: true, name: true } },
        seat: { select: { id: true, seatNumber: true } },
        membership: { select: { id: true, status: true, endDate: true } },
        student: { select: { fullName: true, studentRegId: true } },
        cancellationRequests: {
          orderBy: { requestedAt: 'desc' },
        },
      },
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found.',
      });
    }

    if (booking.bookingStatus !== 'CONFIRMED') {
      return res.status(400).json({
        success: false,
        message:
          'Only confirmed seat bookings are eligible for a cancellation request.',
      });
    }

    const today = parseCalendarDate(getKolkataTodayIso());
    if (
      booking.membership?.status === 'EXPIRED' ||
      booking.endDate < today
    ) {
      return res.status(400).json({
        success: false,
        message: 'This booking has already expired.',
      });
    }

    const hasPending = booking.cancellationRequests.some(
      (r) => r.status === 'PENDING',
    );
    if (hasPending) {
      return res.status(409).json({
        success: false,
        message:
          'A cancellation request is already pending Admin approval for this booking.',
      });
    }

    const isResubmission = booking.cancellationRequests.some(
      (r) => r.status === 'REJECTED',
    );

    const requestCode = `SLC-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;

    const created = await prisma.$transaction(async (tx) => {
      const reqRecord = await tx.cancellationRequest.create({
        data: {
          requestCode,
          studentId: userId,
          bookingId: booking.id,
          membershipId: booking.membership?.id ?? null,
          hallId: booking.hallId,
          seatId: booking.seatId,
          reason,
          status: 'PENDING',
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          targetUserId: userId,
          action: isResubmission
            ? 'RESUBMIT_CANCELLATION_REQUEST'
            : 'SUBMIT_CANCELLATION_REQUEST',
          resourceType: 'CancellationRequest',
          resourceId: reqRecord.id,
          metadata: {
            requestCode: reqRecord.requestCode,
            bookingCode: booking.bookingCode,
            hallCode: booking.hall.code,
            seatNumber: booking.seat.seatNumber,
            reason,
          },
          ipAddress: req.ip ?? null,
        },
      });

      return reqRecord;
    });

    await createNotification({
      userId,
      recipientRole: 'STUDENT',
      title: 'Cancellation Request Submitted',
      message: `Your cancellation request (${created.requestCode}) for ${booking.hall.name}, Cabin ${booking.seat.seatNumber} (${booking.bookingCode}) has been submitted successfully. Please wait for Admin approval.`,
      type: 'CANCELLATION_REQUEST_SUBMITTED',
      linkUrl: '/student/bookings',
      bookingId: booking.id,
      relatedRecordId: created.id,
      eventKey: `cancel-req-student:${created.id}`,
    });

    await notifyActiveAdmins({
      title: isResubmission
        ? 'Cancellation Request Resubmitted'
        : 'New Seat Cancellation Request',
      message: `${booking.student.fullName} (${booking.student.studentRegId || 'Student'}) requested cancellation for ${booking.hall.name}, Cabin ${booking.seat.seatNumber} (${booking.bookingCode}).`,
      type: isResubmission
        ? 'CANCELLATION_REQUEST_RESUBMITTED'
        : 'NEW_CANCELLATION_REQUEST',
      linkUrl: '/admin/cancellation-requests',
      bookingId: booking.id,
      relatedRecordId: created.id,
      eventKey: `cancel-req-admin:${created.id}`,
      requiredPermission: 'manageBookings',
    });

    return res.status(201).json({
      success: true,
      request: created,
      message:
        'Your cancellation request has been submitted successfully. Please wait for Admin approval.',
    });
  } catch (err) {
    console.error('[Cancellation Request] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to submit cancellation request.',
    });
  }
});

bookingRouter.get('/:bookingId/ticket/pdf', async (req, res) => {
  try {
    const booking = await prisma.booking.findFirst({
      where: {
        id: req.params.bookingId,
        studentId: req.authUser!.id,
      },
    });
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found.',
      });
    }

    const { buffer, filename } = await generateBookingTicketPdfBuffer(
      booking.id,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    return res.send(buffer);
  } catch (err) {
    return res.status(400).json({
      success: false,
      message:
        err instanceof Error ? err.message : 'Unable to generate ticket PDF.',
    });
  }
});

bookingRouter.get('/payments/:paymentId/receipt/pdf', async (req, res) => {
  try {
    const payment = await prisma.payment.findFirst({
      where: {
        id: req.params.paymentId,
        userId: req.authUser!.id,
        deletedAt: null,
      },
    });
    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Payment not found.',
      });
    }

    const { buffer, filename } = await generatePaymentReceiptPdfBuffer(
      payment.id,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    return res.send(buffer);
  } catch (err) {
    return res.status(400).json({
      success: false,
      message:
        err instanceof Error ? err.message : 'Unable to generate receipt PDF.',
    });
  }
});
