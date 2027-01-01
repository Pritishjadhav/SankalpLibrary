import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import multer from 'multer';
import ExcelJS from 'exceljs';
import { PDFDocument } from '../utils/pdfkit';
import { z } from 'zod';
import { prisma } from '../db/prisma';
import {
  requireAuth,
  requirePrimaryAdmin,
  requireRole,
  requireSameOrigin,
} from '../middleware/auth';
import {
  exportAdminDashboardDetail,
  getAdminDashboardDetail,
} from '../services/adminDashboardDetailService';
import {
  ensureConfirmedSeatReservation,
  getHallSeatAvailability,
  lockAndVerifySeatAvailability,
  resolvePlanPricing,
} from '../services/bookingAvailabilityService';
import {
  generateBookingCode,
  generateReceiptNumber,
} from '../services/counterService';
import { createNotification } from '../services/notificationService';
import {
  deletePrivateObject,
  getSignedObjectUrl,
  readPrivateObjectBuffer,
  storePrivateObject,
  validateMagicBytes,
} from '../services/storageService';
import {
  calculateMembershipEndDate,
  getKolkataDayBounds,
  getKolkataTodayIso,
  parseCalendarDate,
  resolveKolkataDateRange,
} from '../utils/bookingDates';

export const adminOpsRouter = Router();

adminOpsRouter.use(requireAuth, requireRole('ADMIN'), requireSameOrigin);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

type PermissionKey =
  | 'manageHalls'
  | 'manageSeats'
  | 'manageBookings'
  | 'managePlans'
  | 'verifyPayments'
  | 'configureQr'
  | 'applyDiscounts'
  | 'processRefunds'
  | 'viewReports'
  | 'accessDocuments';

async function hasAdminPermission(
  req: Request,
  key: PermissionKey,
): Promise<boolean> {
  if (!req.authUser) return false;
  if (req.authUser.isPrimaryAdmin) return true;
  const perm = await prisma.adminPermission.findUnique({
    where: { userId: req.authUser.id },
  });
  return Boolean(perm?.[key]);
}

function getExtFromMime(mime: string): string {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return 'jpg';
}

/**
 * GET /api/admin/ops/stats
 */

adminOpsRouter.get('/stats', async (req: Request, res: Response) => {
  try {
    const hallId = typeof req.query.hallId === 'string' ? req.query.hallId : '';
    const timeSlotId =
      typeof req.query.timeSlotId === 'string' ? req.query.timeSlotId : '';
    const datePreset =
      typeof req.query.datePreset === 'string'
        ? req.query.datePreset
        : 'this_month';
    const customFrom =
      typeof req.query.from === 'string' ? req.query.from : undefined;
    const customTo = typeof req.query.to === 'string' ? req.query.to : undefined;

    const todayIso = getKolkataTodayIso();
    const { dayDate, weekAhead } = getKolkataDayBounds(todayIso);
    const threeDaysAhead = new Date(
      dayDate.getTime() + 3 * 24 * 60 * 60 * 1000,
    );
    const monthStartIso = `${todayIso.slice(0, 7)}-01`;
    const monthStartUtc = new Date(`${monthStartIso}T00:00:00+05:30`);
    const todayStartUtc = new Date(`${todayIso}T00:00:00+05:30`);
    const todayEndUtc = new Date(`${todayIso}T23:59:59.999+05:30`);

    const appliedRange = resolveKolkataDateRange(
      datePreset,
      todayIso,
      customFrom,
      customTo,
    );

    const [curYear, curMonth] = todayIso.slice(0, 7).split('-').map(Number);
    const sixMonthsStartIso = new Date(Date.UTC(curYear, curMonth - 6, 1))
      .toISOString()
      .slice(0, 10);
    const sixMonthsStartUtc = new Date(`${sixMonthsStartIso}T00:00:00+05:30`);

    const now = new Date();

    const [
      students,
      halls,
      activeReservationsToday,
      activeMembershipsList,
      upcomingMemberships,
      expiredMemberships,
      pendingBookingsList,
      confirmedBookings,
      upcomingConfirmedReservations,
      cancelledBookings,
      allVerifiedPayments,
      pendingPaymentsList,
      depositsList,
      refundsList,
      recentBookings6m,
      unreadAdminNotifications,
    ] = await Promise.all([
      prisma.user.findMany({
        where: { role: 'STUDENT', deletedAt: null },
        select: {
          id: true,
          isActive: true,
          createdAt: true,
          studentProfile: {
            select: {
              isComplete: true,
              gender: true,
            },
          },
        },
      }),
      prisma.hall.findMany({
        where: hallId ? { id: hallId } : { isActive: true },
        orderBy: { displayOrder: 'asc' },
        include: {
          seats: {
            where: { isActive: true },
            select: { id: true, status: true },
          },
        },
      }),
      prisma.seatReservation.findMany({
        where: {
          status: 'ACTIVE',
          startDate: { lte: dayDate },
          endDate: { gte: dayDate },
          ...(hallId ? { hallId } : {}),
          ...(timeSlotId ? { timeSlotId } : {}),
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
          booking: {
            select: {
              studentId: true,
              bookingStatus: true,
              student: {
                select: {
                  studentProfile: { select: { gender: true } },
                },
              },
            },
          },
        },
      }),
      prisma.membership.findMany({
        where: {
          status: { in: ['ACTIVE', 'EXPIRING_SOON'] },
          endDate: { gte: dayDate },
          user: { deletedAt: null },
          ...(hallId ? { hallId } : {}),
          ...(timeSlotId ? { timeSlotId } : {}),
        },
        select: {
          id: true,
          userId: true,
          endDate: true,
          plan: {
            select: {
              name: true,
              durationValue: true,
              durationUnit: true,
            },
          },
          user: {
            select: {
              studentProfile: { select: { gender: true } },
            },
          },
        },
      }),
      prisma.membership.count({
        where: {
          status: 'UPCOMING',
          user: { deletedAt: null },
          ...(hallId ? { hallId } : {}),
          ...(timeSlotId ? { timeSlotId } : {}),
        },
      }),
      prisma.membership.count({
        where: {
          status: 'EXPIRED',
          user: { deletedAt: null },
          ...(hallId ? { hallId } : {}),
          ...(timeSlotId ? { timeSlotId } : {}),
        },
      }),
      prisma.booking.findMany({
        where: {
          bookingStatus: {
            in: [
              'CHECKOUT_HOLD',
              'PAYMENT_UNDER_REVIEW',
              'ADDITIONAL_INFO_REQUIRED',
            ],
          },
          student: { deletedAt: null },
          ...(hallId ? { hallId } : {}),
          ...(timeSlotId ? { timeSlotId } : {}),
        },
        select: {
          id: true,
          pricingSnapshot: true,
        },
      }),
      prisma.booking.findMany({
        where: {
          bookingStatus: 'CONFIRMED',
          student: { deletedAt: null },
          ...(hallId ? { hallId } : {}),
          ...(timeSlotId ? { timeSlotId } : {}),
        },
        select: {
          id: true,
          pricingSnapshot: true,
        },
      }),
      prisma.seatReservation.findMany({
        where: {
          status: 'ACTIVE',
          kind: 'CONFIRMED',
          startDate: { gt: dayDate },
          ...(hallId ? { hallId } : {}),
          ...(timeSlotId ? { timeSlotId } : {}),
          booking: {
            bookingStatus: 'CONFIRMED',
            student: { deletedAt: null },
          },
        },
        select: {
          hallId: true,
          seatId: true,
        },
      }),
      prisma.booking.count({
        where: {
          bookingStatus: 'CANCELLED',
          student: { deletedAt: null },
          ...(hallId ? { hallId } : {}),
          ...(timeSlotId ? { timeSlotId } : {}),
        },
      }),
      prisma.payment.findMany({
        where: { status: 'VERIFIED', deletedAt: null },
        select: {
          id: true,
          method: true,
          amountPaise: true,
          verifiedAt: true,
          createdAt: true,
          booking: {
            select: {
              pricingSnapshot: true,
            },
          },
        },
      }),
      prisma.payment.findMany({
        where: {
          deletedAt: null,
          status: { in: ['PROOF_SUBMITTED', 'UNDER_VERIFICATION'] },
          user: { deletedAt: null },
        },
        select: {
          id: true,
          method: true,
          amountPaise: true,
        },
      }),
      prisma.depositTransaction.findMany({
        select: {
          status: true,
          amountPaise: true,
          createdAt: true,
        },
      }),
      prisma.refund.findMany({
        where: { status: 'COMPLETED' },
        select: {
          approvedAmountPaise: true,
          requestedAmountPaise: true,
          processedAt: true,
          createdAt: true,
        },
      }),
      prisma.booking.findMany({
        where: {
          createdAt: { gte: sixMonthsStartUtc },
          bookingStatus: { notIn: ['CANCELLED', 'REJECTED', 'EXPIRED'] },
        },
        select: {
          id: true,
          createdAt: true,
        },
      }),
      prisma.notification.count({
        where: { userId: req.authUser!.id, isRead: false },
      }),
    ]);

    // Student & Gender Analytics (unique students)
    let totalActiveStudents = 0;
    let completedProfiles = 0;
    let newRegistrationsThisMonth = 0;
    let registeredBoys = 0;
    let registeredGirls = 0;
    let registeredOtherGender = 0;

    for (const st of students) {
      if (st.isActive) totalActiveStudents++;
      if (st.studentProfile?.isComplete) completedProfiles++;
      if (st.createdAt >= monthStartUtc) newRegistrationsThisMonth++;
      const g = st.studentProfile?.gender?.toUpperCase();
      if (g === 'MALE') registeredBoys++;
      else if (g === 'FEMALE') registeredGirls++;
      else registeredOtherGender++;
    }
    const totalStudents = students.length;
    const incompleteProfiles = Math.max(0, totalStudents - completedProfiles);

    // Membership Breakdown
    const activeMemberBoysIds = new Set<string>();
    const activeMemberGirlsIds = new Set<string>();
    let monthlyMemberships = 0;
    let threeMonthMemberships = 0;
    let sixMonthMemberships = 0;
    let customMemberships = 0;
    let expiringToday = 0;
    let expiringWithin3Days = 0;
    let expiringWithin7Days = 0;
    const planDistMap = new Map<string, number>();

    for (const m of activeMembershipsList) {
      const g = m.user.studentProfile?.gender?.toUpperCase();
      if (g === 'MALE') activeMemberBoysIds.add(m.userId);
      else if (g === 'FEMALE') activeMemberGirlsIds.add(m.userId);

      const { durationValue, durationUnit, name } = m.plan;
      if (durationUnit === 'MONTHS' && durationValue === 1) {
        monthlyMemberships++;
      } else if (durationUnit === 'MONTHS' && durationValue === 3) {
        threeMonthMemberships++;
      } else if (durationUnit === 'MONTHS' && durationValue === 6) {
        sixMonthMemberships++;
      } else {
        customMemberships++;
      }

      planDistMap.set(name, (planDistMap.get(name) ?? 0) + 1);

      if (m.endDate.getTime() === dayDate.getTime()) {
        expiringToday++;
      }
      if (m.endDate >= dayDate && m.endDate <= threeDaysAhead) {
        expiringWithin3Days++;
      }
      if (m.endDate >= dayDate && m.endDate <= weekAhead) {
        expiringWithin7Days++;
      }
    }

    const pendingBookingRequests = pendingBookingsList.length;
    const pendingRenewalRequests = pendingBookingsList.filter((b) => {
      const snap = b.pricingSnapshot as Record<string, unknown> | null;
      return Boolean(snap?.isRenewal);
    }).length;

    const pendingVerifications = pendingPaymentsList.length;
    const pendingCashApprovals = pendingPaymentsList.filter(
      (p) => p.method === 'CASH',
    ).length;
    const pendingUpiApprovals = pendingPaymentsList.filter(
      (p) => p.method === 'UPI_QR',
    ).length;
    const pendingPaymentAmountPaise = pendingPaymentsList.reduce(
      (sum, p) => sum + p.amountPaise,
      0,
    );

    // Financial Overview
    let totalRevenuePaise = 0;
    let currentMonthRevenuePaise = 0;
    let todayRevenuePaise = 0;
    let filteredRevenuePaise = 0;
    let totalCashPaymentsPaise = 0;
    let totalCashCount = 0;
    let totalUpiPaymentsPaise = 0;
    let totalUpiCount = 0;
    let totalApprovedCount = 0;
    let renewalRevenuePaise = 0;

    for (const p of allVerifiedPayments) {
      const effectiveAt = p.verifiedAt ?? p.createdAt;
      totalRevenuePaise += p.amountPaise;

      if (effectiveAt >= monthStartUtc) {
        currentMonthRevenuePaise += p.amountPaise;
      }
      if (effectiveAt >= todayStartUtc && effectiveAt <= todayEndUtc) {
        todayRevenuePaise += p.amountPaise;
      }
      if (
        effectiveAt >= appliedRange.startUtc &&
        effectiveAt <= appliedRange.endUtc
      ) {
        filteredRevenuePaise += p.amountPaise;
        totalApprovedCount++;
        if (p.method === 'CASH') {
          totalCashPaymentsPaise += p.amountPaise;
          totalCashCount++;
        } else if (p.method === 'UPI_QR') {
          totalUpiPaymentsPaise += p.amountPaise;
          totalUpiCount++;
        }
        const snap = p.booking?.pricingSnapshot as
          | Record<string, unknown>
          | null;
        if (snap?.isRenewal) {
          renewalRevenuePaise += p.amountPaise;
        }
      }
    }

    const totalSecurityDepositsPaise = depositsList
      .filter(
        (d) =>
          d.status === 'COLLECTED' &&
          d.createdAt >= appliedRange.startUtc &&
          d.createdAt <= appliedRange.endUtc,
      )
      .reduce((sum, d) => sum + d.amountPaise, 0);

    const refundedDepositsPaise = depositsList
      .filter(
        (d) =>
          d.status === 'REFUNDED' &&
          d.createdAt >= appliedRange.startUtc &&
          d.createdAt <= appliedRange.endUtc,
      )
      .reduce((sum, d) => sum + d.amountPaise, 0);

    const processedRefundsPaise = refundsList
      .filter((r) => {
        const dt = r.processedAt ?? r.createdAt;
        return dt >= appliedRange.startUtc && dt <= appliedRange.endUtc;
      })
      .reduce(
        (sum, r) => sum + (r.approvedAmountPaise ?? r.requestedAmountPaise),
        0,
      );
    const refundedAmountPaise = processedRefundsPaise + refundedDepositsPaise;

    // 6-Month Charts (IST calendar months)
    const monthBuckets: Array<{
      key: string;
      label: string;
      revenuePaise: number;
      registrations: number;
      bookings: number;
    }> = [];
    for (let i = 5; i >= 0; i--) {
      const dt = new Date(Date.UTC(curYear, curMonth - 1 - i, 1));
      const key = dt.toISOString().slice(0, 7);
      const label = new Intl.DateTimeFormat('en-IN', {
        month: 'short',
        timeZone: 'UTC',
      }).format(dt);
      monthBuckets.push({
        key,
        label,
        revenuePaise: 0,
        registrations: 0,
        bookings: 0,
      });
    }
    const bucketMap = new Map(monthBuckets.map((b) => [b.key, b]));
    const toIstMonthKey = (d: Date) =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })
        .format(d)
        .slice(0, 7);

    for (const p of allVerifiedPayments) {
      const b = bucketMap.get(toIstMonthKey(p.verifiedAt ?? p.createdAt));
      if (b) b.revenuePaise += p.amountPaise;
    }
    for (const st of students) {
      const b = bucketMap.get(toIstMonthKey(st.createdAt));
      if (b) b.registrations++;
    }
    for (const bk of recentBookings6m) {
      const b = bucketMap.get(toIstMonthKey(bk.createdAt));
      if (b) b.bookings++;
    }

    const activeConfirmedStudentIds = new Set<string>();
    const activeConfirmedBoysIds = new Set<string>();
    const activeConfirmedGirlsIds = new Set<string>();

    // Hall-wise occupancy & gender reconciliation
    let totalSeats = 0;
    let availableSeats = 0;
    let confirmedOccupiedSeats = 0;
    let tempReservedSeats = 0;
    let maintenanceSeats = 0;

    const hallBreakdown = halls.map((hall) => {
      const hallResv = activeReservationsToday.filter(
        (r) => r.hallId === hall.id,
      );
      const confirmedSeatIds = new Set<string>();
      const tempSeatIds = new Set<string>();
      const hallBoysIds = new Set<string>();
      const hallGirlsIds = new Set<string>();
      const hallOtherIds = new Set<string>();

      for (const r of hallResv) {
        if (
          r.kind === 'CONFIRMED' &&
          r.booking?.bookingStatus === 'CONFIRMED'
        ) {
          confirmedSeatIds.add(r.seatId);
          const sid = r.booking?.studentId;
          const g = r.booking?.student.studentProfile?.gender?.toUpperCase();
          if (sid) {
            activeConfirmedStudentIds.add(sid);
            if (g === 'MALE') {
              hallBoysIds.add(sid);
              activeConfirmedBoysIds.add(sid);
            } else if (g === 'FEMALE') {
              hallGirlsIds.add(sid);
              activeConfirmedGirlsIds.add(sid);
            } else {
              hallOtherIds.add(sid);
            }
          }
        } else {
          tempSeatIds.add(r.seatId);
        }
      }

      let hallAvail = 0;
      let hallConf = 0;
      let hallTemp = 0;
      let hallBlocked = 0;

      for (const s of hall.seats) {
        if (s.status === 'MAINTENANCE' || hall.isUnderMaintenance) {
          hallBlocked++;
        } else if (confirmedSeatIds.has(s.id)) {
          hallConf++;
        } else if (tempSeatIds.has(s.id)) {
          hallTemp++;
        } else {
          hallAvail++;
        }
      }

      const hallTotal = hall.seats.length;
      const occupancyPct =
        hallTotal > 0 ? Math.round((hallConf / hallTotal) * 100) : 0;
      const upcomingConfirmedCabins = new Set(
        upcomingConfirmedReservations
          .filter((r) => r.hallId === hall.id && !confirmedSeatIds.has(r.seatId))
          .map((r) => r.seatId),
      ).size;

      totalSeats += hallTotal;
      availableSeats += hallAvail;
      confirmedOccupiedSeats += hallConf;
      tempReservedSeats += hallTemp;
      maintenanceSeats += hallBlocked;

      return {
        id: hall.id,
        code: hall.code,
        name: hall.name,
        genderEligibility: hall.genderEligibility,
        totalCabins: hallTotal,
        availableCabins: hallAvail,
        confirmedBookedCabins: hallConf,
        upcomingConfirmedCabins,
        tempReservedCabins: hallTemp,
        blockedCabins: hallBlocked,
        boysActiveBookings: hallBoysIds.size,
        girlsActiveBookings: hallGirlsIds.size,
        otherActiveBookings: hallOtherIds.size,
        occupancyPct,
        remainingCapacity: hallAvail,
      };
    });

    const overallOccupancyPct =
      totalSeats > 0
        ? Math.round((confirmedOccupiedSeats / totalSeats) * 100)
        : 0;
    const upcomingSeats = new Set(
      upcomingConfirmedReservations.map((r) => r.seatId),
    ).size;

    const completedRenewals = confirmedBookings.filter((b) => {
      const snap = b.pricingSnapshot as Record<string, unknown> | null;
      return Boolean(snap?.isRenewal);
    }).length;

    const studentsWithActiveMemberships = new Set(
      activeMembershipsList.map((m) => m.userId),
    ).size;

    const completedRefundsAllTimePaise = refundsList.reduce(
      (sum, r) => sum + (r.approvedAmountPaise ?? r.requestedAmountPaise),
      0,
    );

    const rejectedPaymentsCount = await prisma.payment.count({
      where: { status: 'REJECTED', deletedAt: null },
    });

    return res.json({
      success: true,
      stats: {
        totalStudents,
        totalActiveStudents,
        totalInactiveStudents: Math.max(0, totalStudents - totalActiveStudents),
        completedProfiles,
        incompleteProfiles,
        newRegistrationsThisMonth,
        registeredBoys,
        registeredGirls,
        registeredOtherGender,
        studentsWithAllocatedCabins: activeConfirmedStudentIds.size,
        studentsWithoutAllocatedCabins: Math.max(
          0,
          totalStudents - activeConfirmedStudentIds.size,
        ),
        studentsWithActiveMemberships,
        boysWithActiveMemberships: activeMemberBoysIds.size,
        girlsWithActiveMemberships: activeMemberGirlsIds.size,
        boysWithoutActiveBookings: Math.max(
          0,
          registeredBoys - activeConfirmedBoysIds.size,
        ),
        girlsWithoutActiveBookings: Math.max(
          0,
          registeredGirls - activeConfirmedGirlsIds.size,
        ),
        totalHalls: halls.length,
        totalSeats,
        availableSeats,
        confirmedOccupiedSeats,
        upcomingSeats,
        tempReservedSeats,
        maintenanceSeats,
        overallOccupancyPct,
        activeMemberships: activeMembershipsList.length,
        upcomingMemberships,
        expiringMemberships: expiringWithin7Days,
        expiredMemberships,
        pendingBookingRequests,
        pendingVerifications,
        pendingCashApprovals,
        pendingUpiApprovals,
        pendingRenewalRequests,
        completedRenewals,
        rejectedPaymentsCount,
        unreadAdminNotifications,
        confirmedBookings: confirmedBookings.length,
        cancelledBookings,
      },
      membershipOverview: {
        activeMemberships: activeMembershipsList.length,
        monthlyMemberships,
        threeMonthMemberships,
        sixMonthMemberships,
        customMemberships,
        expiringToday,
        expiringWithin3Days,
        expiringWithin7Days,
        expiredMemberships,
        pendingRenewalRequests,
        completedRenewals,
      },
      financialOverview: {
        totalRevenuePaise: Math.max(
          0,
          totalRevenuePaise - completedRefundsAllTimePaise,
        ),
        currentMonthRevenuePaise,
        todayRevenuePaise,
        filteredRevenuePaise: Math.max(
          0,
          filteredRevenuePaise - processedRefundsPaise,
        ),
        totalCashPaymentsPaise,
        totalCashCount,
        totalUpiPaymentsPaise,
        totalUpiCount,
        totalApprovedPaymentsPaise: filteredRevenuePaise,
        totalApprovedCount,
        pendingPaymentAmountPaise,
        totalSecurityDepositsPaise,
        refundedAmountPaise,
        renewalRevenuePaise,
        appliedRange: {
          preset: datePreset,
          fromIso: appliedRange.fromIso,
          toIso: appliedRange.toIso,
        },
      },
      analytics: {
        monthlyRevenue: monthBuckets.map((b) => ({
          month: b.label,
          monthKey: b.key,
          revenueInr: Math.round(b.revenuePaise / 100),
        })),
        monthlyRegistrations: monthBuckets.map((b) => ({
          month: b.label,
          monthKey: b.key,
          count: b.registrations,
        })),
        monthlyBookings: monthBuckets.map((b) => ({
          month: b.label,
          monthKey: b.key,
          count: b.bookings,
        })),
        planDistribution: Array.from(planDistMap.entries()).map(
          ([name, count]) => ({ name, count }),
        ),
        cashVsUpi: {
          cashInr: Math.round(totalCashPaymentsPaise / 100),
          upiInr: Math.round(totalUpiPaymentsPaise / 100),
          cashCount: totalCashCount,
          upiCount: totalUpiCount,
        },
      },
      halls: hallBreakdown,
    });
  } catch (err) {
    console.error('[AdminOps Stats] Error:', err);
    return res
      .status(500)
      .json({ success: false, message: 'Failed to load dashboard statistics.' });
  }
});

adminOpsRouter.get(
  '/dashboard-details/:metric',
  async (req: Request, res: Response) => {
    try {
      const metric = String(req.params.metric);
      const q = req.query;
      const result = await getAdminDashboardDetail({
        metric,
        search: typeof q.search === 'string' ? q.search : undefined,
        hallId: typeof q.hallId === 'string' ? q.hallId : undefined,
        timeSlotId: typeof q.timeSlotId === 'string' ? q.timeSlotId : undefined,
        datePreset: typeof q.datePreset === 'string' ? q.datePreset : undefined,
        from: typeof q.from === 'string' ? q.from : undefined,
        to: typeof q.to === 'string' ? q.to : undefined,
        month: typeof q.month === 'string' ? q.month : undefined,
        planName: typeof q.planName === 'string' ? q.planName : undefined,
        gender: typeof q.gender === 'string' ? q.gender : undefined,
        method: typeof q.method === 'string' ? q.method : undefined,
        sortBy: typeof q.sortBy === 'string' ? q.sortBy : undefined,
        sortDir: q.sortDir === 'asc' ? 'asc' : 'desc',
        page: typeof q.page === 'string' ? Number(q.page) : 1,
        limit: typeof q.limit === 'string' ? Number(q.limit) : 25,
      });
      return res.json({ success: true, ...result });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.startsWith('Unknown dashboard metric')) {
        return res.status(404).json({ success: false, message: msg });
      }
      console.error('[AdminOps DashboardDetails] Error:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to load detailed records.',
      });
    }
  },
);

adminOpsRouter.get(
  '/dashboard-details/:metric/export',
  async (req: Request, res: Response) => {
    try {
      const metric = String(req.params.metric);
      const format = req.query.format === 'pdf' ? 'pdf' : 'xlsx';
      const q = req.query;
      const exported = await exportAdminDashboardDetail(
        {
          metric,
          search: typeof q.search === 'string' ? q.search : undefined,
          hallId: typeof q.hallId === 'string' ? q.hallId : undefined,
          timeSlotId:
            typeof q.timeSlotId === 'string' ? q.timeSlotId : undefined,
          datePreset:
            typeof q.datePreset === 'string' ? q.datePreset : undefined,
          from: typeof q.from === 'string' ? q.from : undefined,
          to: typeof q.to === 'string' ? q.to : undefined,
          month: typeof q.month === 'string' ? q.month : undefined,
          planName: typeof q.planName === 'string' ? q.planName : undefined,
          sortBy: typeof q.sortBy === 'string' ? q.sortBy : undefined,
          sortDir: q.sortDir === 'asc' ? 'asc' : 'desc',
        },
        format,
      );
      res.setHeader('Content-Type', exported.contentType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${exported.filename}"`,
      );
      return res.send(exported.buffer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.startsWith('Unknown dashboard metric')) {
        return res.status(404).json({ success: false, message: msg });
      }
      console.error('[AdminOps DashboardDetailsExport] Error:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to export detailed records.',
      });
    }
  },
);

/**
 * GET /api/admin/ops/halls
 */
adminOpsRouter.get('/halls', async (_req: Request, res: Response) => {
  try {
    const halls = await prisma.hall.findMany({
      orderBy: { displayOrder: 'asc' },
      include: {
        facilities: true,
        seatLayout: true,
        hallTimeSlots: {
          include: { timeSlot: true },
        },
        _count: {
          select: { seats: { where: { isActive: true } } },
        },
      },
    });
    return res.json({
      success: true,
      halls: halls.map((h) => ({
        ...h,
        photoUrl: h.photoStorageKey
          ? `/api/admin/ops/halls/${h.id}/photo?v=${h.updatedAt.getTime()}`
          : null,
      })),
    });
  } catch (err) {
    console.error('[AdminOps Halls] Error:', err);
    return res
      .status(500)
      .json({ success: false, message: 'Failed to load halls.' });
  }
});

const createHallSchema = z.object({
  code: z.string().trim().min(2).max(20),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).default(''),
  genderEligibility: z.enum(['BOYS_AND_GIRLS', 'BOYS_ONLY', 'GIRLS_ONLY']),
  seatPrefix: z.string().trim().min(1).max(6),
  totalCapacity: z.number().int().min(1).max(500),
  rows: z.number().int().min(1).max(50),
  columns: z.number().int().min(1).max(30),
  openingHours: z.string().trim().max(120).optional(),
  supportsTimeSlots: z.boolean().optional(),
  allowSharedSlotBooking: z.boolean().optional(),
  facilities: z.array(z.string().trim().min(1).max(100)).optional(),
  timeSlotIds: z.array(z.string()).optional(),
});

/**
 * POST /api/admin/ops/halls
 */
adminOpsRouter.post('/halls', async (req: Request, res: Response) => {
  try {
    if (!(await hasAdminPermission(req, 'manageHalls'))) {
      return res
        .status(403)
        .json({ success: false, message: 'Missing permission: manageHalls.' });
    }
    const parsed = createHallSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: parsed.error.issues[0]?.message || 'Invalid hall input.',
      });
    }

    const d = parsed.data;
    const existing = await prisma.hall.findUnique({ where: { code: d.code } });
    if (existing) {
      return res
        .status(409)
        .json({ success: false, message: 'A hall with this code already exists.' });
    }

    const maxOrder = await prisma.hall.aggregate({
      _max: { displayOrder: true },
    });

    const hall = await prisma.$transaction(async (tx) => {
      const created = await tx.hall.create({
        data: {
          code: d.code,
          name: d.name,
          description: d.description || `${d.name} dedicated study hall`,
          genderEligibility: d.genderEligibility,
          totalCapacity: d.totalCapacity,
          openingHours: d.openingHours ?? '06:00 AM – 10:00 PM',
          supportsTimeSlots: d.supportsTimeSlots ?? false,
          allowSharedSlotBooking: d.allowSharedSlotBooking ?? false,
          displayOrder: (maxOrder._max.displayOrder ?? 0) + 1,
        },
      });

      await tx.seatLayout.create({
        data: {
          hallId: created.id,
          rows: d.rows,
          columns: d.columns,
          aisleAfterCols: JSON.stringify(
            d.columns >= 6 ? [Math.floor(d.columns / 2)] : [],
          ),
          entranceLabel: 'Main Entrance',
        },
      });

      if (d.facilities && d.facilities.length > 0) {
        await tx.hallFacility.createMany({
          data: d.facilities.map((name) => ({
            hallId: created.id,
            name,
            isEnabled: true,
          })),
        });
      }

      if (d.timeSlotIds && d.timeSlotIds.length > 0) {
        await tx.hallTimeSlot.createMany({
          data: d.timeSlotIds.map((timeSlotId) => ({
            hallId: created.id,
            timeSlotId,
          })),
        });
      }

      const prefix = d.seatPrefix.toUpperCase();
      const seatsData = [];
      for (let i = 1; i <= d.totalCapacity; i++) {
        const idx = i - 1;
        const rowIndex = Math.floor(idx / d.columns) + 1;
        const colIndex = (idx % d.columns) + 1;
        const seatNumber = `${prefix}-${String(i).padStart(2, '0')}`;
        seatsData.push({
          hallId: created.id,
          seatNumber,
          rowIndex,
          colIndex,
        });
      }
      await tx.seat.createMany({ data: seatsData });

      await tx.auditLog.create({
        data: {
          actorUserId: req.authUser!.id,
          action: 'HALL_CREATED',
          resourceType: 'Hall',
          resourceId: created.id,
          metadata: {
            code: created.code,
            name: created.name,
            totalCapacity: d.totalCapacity,
          },
        },
      });

      return created;
    });

    return res.status(201).json({ success: true, hall });
  } catch (err) {
    console.error('[AdminOps CreateHall] Error:', err);
    return res
      .status(500)
      .json({ success: false, message: 'Failed to create study hall.' });
  }
});

const updateHallSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(1000).optional(),
  genderEligibility: z
    .enum(['BOYS_AND_GIRLS', 'BOYS_ONLY', 'GIRLS_ONLY'])
    .optional(),
  openingHours: z.string().trim().max(120).optional(),
  isActive: z.boolean().optional(),
  isUnderMaintenance: z.boolean().optional(),
  maintenanceNote: z.string().trim().max(300).nullable().optional(),
  supportsTimeSlots: z.boolean().optional(),
  allowSharedSlotBooking: z.boolean().optional(),
  rows: z.number().int().min(1).max(50).optional(),
  columns: z.number().int().min(1).max(30).optional(),
  aisleAfterCols: z.array(z.number().int().min(1).max(30)).optional(),
  entranceLabel: z.string().trim().max(60).optional(),
  totalCapacity: z.number().int().min(1).max(500).optional(),
  facilities: z
    .array(z.object({ name: z.string().trim().min(1), isEnabled: z.boolean() }))
    .optional(),
  timeSlotIds: z.array(z.string()).optional(),
});

/**
 * PUT /api/admin/ops/halls/:id
 */
adminOpsRouter.put('/halls/:id', async (req: Request, res: Response) => {
  try {
    if (!(await hasAdminPermission(req, 'manageHalls'))) {
      return res
        .status(403)
        .json({ success: false, message: 'Missing permission: manageHalls.' });
    }
    const id = String(req.params.id);
    const parsed = updateHallSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: parsed.error.issues[0]?.message || 'Invalid hall update.',
      });
    }

    const hall = await prisma.hall.findUnique({
      where: { id },
      include: {
        seats: { orderBy: { seatNumber: 'asc' } },
        seatLayout: true,
      },
    });
    if (!hall) {
      return res.status(404).json({ success: false, message: 'Hall not found.' });
    }

    const d = parsed.data;
    const now = new Date();

    if (d.isActive === false) {
      const activeCount = await prisma.seatReservation.count({
        where: {
          hallId: id,
          status: 'ACTIVE',
          kind: 'CONFIRMED',
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
      });
      if (activeCount > 0) {
        return res.status(409).json({
          success: false,
          message: `Cannot deactivate hall while ${activeCount} confirmed seat reservation(s) are active. Transfer or cancel them first.`,
        });
      }
    }

    const seatPrefix =
      hall.seats[0]?.seatNumber.split('-')[0] ||
      hall.code.replace(/[^A-Z]/gi, '').slice(0, 1).toUpperCase() ||
      'S';

    await prisma.$transaction(async (tx) => {
      const columns = d.columns ?? hall.seatLayout?.columns ?? 10;
      const rows =
        d.rows ??
        hall.seatLayout?.rows ??
        Math.ceil(hall.totalCapacity / columns);

      if (d.totalCapacity !== undefined && d.totalCapacity !== hall.seats.length) {
        if (d.totalCapacity < hall.seats.length) {
          const toDeactivate = hall.seats.slice(d.totalCapacity);
          const toDeactivateIds = toDeactivate.map((s) => s.id);
          const activeInRemoved = await tx.seatReservation.count({
            where: {
              seatId: { in: toDeactivateIds },
              status: 'ACTIVE',
              OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
            },
          });
          if (activeInRemoved > 0) {
            throw new Error(
              'Cannot reduce capacity: one or more trailing seats have active reservations.',
            );
          }
          await tx.seat.updateMany({
            where: { id: { in: toDeactivateIds } },
            data: { isActive: false },
          });
        } else {
          await tx.seat.updateMany({
            where: { hallId: id },
            data: { isActive: true },
          });
          for (let i = hall.seats.length + 1; i <= d.totalCapacity; i++) {
            const idx = i - 1;
            const rowIndex = Math.floor(idx / columns) + 1;
            const colIndex = (idx % columns) + 1;
            const seatNumber = `${seatPrefix}-${String(i).padStart(2, '0')}`;
            await tx.seat.upsert({
              where: { hallId_seatNumber: { hallId: id, seatNumber } },
              update: { isActive: true, rowIndex, colIndex },
              create: {
                hallId: id,
                seatNumber,
                rowIndex,
                colIndex,
              },
            });
          }
        }
      }

      await tx.hall.update({
        where: { id },
        data: {
          ...(d.name !== undefined ? { name: d.name } : {}),
          ...(d.description !== undefined ? { description: d.description } : {}),
          ...(d.genderEligibility !== undefined
            ? { genderEligibility: d.genderEligibility }
            : {}),
          ...(d.openingHours !== undefined
            ? { openingHours: d.openingHours }
            : {}),
          ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
          ...(d.isUnderMaintenance !== undefined
            ? { isUnderMaintenance: d.isUnderMaintenance }
            : {}),
          ...(d.maintenanceNote !== undefined
            ? { maintenanceNote: d.maintenanceNote }
            : {}),
          ...(d.supportsTimeSlots !== undefined
            ? { supportsTimeSlots: d.supportsTimeSlots }
            : {}),
          ...(d.allowSharedSlotBooking !== undefined
            ? { allowSharedSlotBooking: d.allowSharedSlotBooking }
            : {}),
          ...(d.totalCapacity !== undefined
            ? { totalCapacity: d.totalCapacity }
            : {}),
        },
      });

      if (hall.seatLayout) {
        await tx.seatLayout.update({
          where: { id: hall.seatLayout.id },
          data: {
            rows,
            columns,
            ...(d.aisleAfterCols
              ? { aisleAfterCols: JSON.stringify(d.aisleAfterCols) }
              : {}),
            ...(d.entranceLabel ? { entranceLabel: d.entranceLabel } : {}),
          },
        });
      }

      if (d.facilities) {
        await tx.hallFacility.deleteMany({ where: { hallId: id } });
        if (d.facilities.length > 0) {
          await tx.hallFacility.createMany({
            data: d.facilities.map((f) => ({
              hallId: id,
              name: f.name,
              isEnabled: f.isEnabled,
            })),
          });
        }
      }

      if (d.timeSlotIds) {
        await tx.hallTimeSlot.deleteMany({ where: { hallId: id } });
        if (d.timeSlotIds.length > 0) {
          await tx.hallTimeSlot.createMany({
            data: d.timeSlotIds.map((timeSlotId) => ({
              hallId: id,
              timeSlotId,
            })),
          });
        }
      }

      await tx.auditLog.create({
        data: {
          actorUserId: req.authUser!.id,
          action: 'HALL_UPDATED',
          resourceType: 'Hall',
          resourceId: id,
        },
      });
    });

    const updated = await prisma.hall.findUnique({
      where: { id },
      include: {
        facilities: true,
        seatLayout: true,
        hallTimeSlots: { include: { timeSlot: true } },
      },
    });
    return res.json({ success: true, hall: updated });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Failed to update study hall.';
    return res.status(409).json({ success: false, message: msg });
  }
});

/**
 * POST /api/admin/ops/halls/:id/photo & GET /api/admin/ops/halls/:id/photo
 */
adminOpsRouter.post(
  '/halls/:id/photo',
  upload.single('photo'),
  async (req: Request, res: Response) => {
    try {
      if (!(await hasAdminPermission(req, 'manageHalls'))) {
        return res
          .status(403)
          .json({ success: false, message: 'Missing permission: manageHalls.' });
      }
      const id = String(req.params.id);
      const hall = await prisma.hall.findUnique({ where: { id } });
      if (!hall) {
        return res.status(404).json({ success: false, message: 'Hall not found.' });
      }
      if (!req.file) {
        return res
          .status(400)
          .json({ success: false, message: 'Please select a photo file.' });
      }
      if (
        !['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(
          req.file.mimetype,
        ) ||
        !validateMagicBytes(req.file.buffer, req.file.mimetype)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid image file. Only JPG, PNG, and WebP are allowed.',
        });
      }

      const ext = getExtFromMime(req.file.mimetype);
      const storageKey = await storePrivateObject({
        userId: id,
        kind: 'HALL_PHOTO',
        buffer: req.file.buffer,
        mimeType: req.file.mimetype,
        extension: ext,
      });

      if (hall.photoStorageKey) {
        await deletePrivateObject(hall.photoStorageKey).catch(() => {});
      }

      await prisma.hall.update({
        where: { id },
        data: {
          photoStorageKey: storageKey,
          photoMimeType: req.file.mimetype,
        },
      });

      return res.json({ success: true, photoStorageKey: storageKey });
    } catch (err) {
      console.error('[AdminOps HallPhoto] Error:', err);
      return res
        .status(500)
        .json({ success: false, message: 'Failed to upload hall photograph.' });
    }
  },
);

adminOpsRouter.get('/halls/:id/photo', async (req: Request, res: Response) => {
  const hall = await prisma.hall.findUnique({
    where: { id: String(req.params.id) },
    select: { photoStorageKey: true, photoMimeType: true },
  });
  if (!hall?.photoStorageKey) {
    return res.status(404).json({ success: false, message: 'No hall photo.' });
  }
  const buffer = await readPrivateObjectBuffer(hall.photoStorageKey);
  res.setHeader('Content-Type', hall.photoMimeType || 'image/jpeg');
  return res.send(buffer);
});

/**
 * GET /api/admin/ops/halls/:id/seats?date=&startDate=&endDate=&includeUpcoming=&timeSlotId=
 */
adminOpsRouter.get('/halls/:id/seats', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const todayIso = getKolkataTodayIso();
    const dateIso =
      typeof req.query.date === 'string' && req.query.date
        ? req.query.date
        : todayIso;
    const startIso =
      typeof req.query.startDate === 'string' && req.query.startDate
        ? req.query.startDate
        : dateIso;
    const includeUpcoming = req.query.includeUpcoming === 'true';
    const endIso =
      typeof req.query.endDate === 'string' && req.query.endDate
        ? req.query.endDate
        : includeUpcoming
          ? '2099-12-31'
          : startIso;

    const startDate = parseCalendarDate(startIso);
    const endDate = parseCalendarDate(endIso);
    const timeSlotId =
      typeof req.query.timeSlotId === 'string' ? req.query.timeSlotId : '';

    const availability = await getHallSeatAvailability({
      hallId: id,
      startDate,
      endDate,
      timeSlotId: timeSlotId || undefined,
      includeOccupantDetails: true,
    });

    if (!availability) {
      return res.status(404).json({ success: false, message: 'Hall not found.' });
    }

    const { hall, seats, stats, upcomingConfirmedBookings } = availability;

    return res.json({
      success: true,
      date: dateIso,
      startDate: startIso,
      endDate: includeUpcoming ? 'ALL_UPCOMING' : endIso,
      stats,
      upcomingConfirmedBookings,
      hall: {
        id: hall.id,
        code: hall.code,
        name: hall.name,
        totalCapacity: hall.totalCapacity,
        layout: hall.seatLayout
          ? {
              ...hall.seatLayout,
              aisleAfterCols: JSON.parse(
                hall.seatLayout.aisleAfterCols || '[]',
              ) as number[],
            }
          : null,
        timeSlots: hall.hallTimeSlots.map((h) => h.timeSlot),
      },
      seats,
    });
  } catch (err) {
    console.error('[AdminOps HallSeats] Error:', err);
    return res
      .status(500)
      .json({ success: false, message: 'Failed to load hall seats.' });
  }
});

/**
 * GET /api/admin/ops/seats/:seatId/details
 */
adminOpsRouter.get(
  '/seats/:seatId/details',
  async (req: Request, res: Response) => {
    try {
      const seatId = String(req.params.seatId);
      const seat = await prisma.seat.findUnique({
        where: { id: seatId },
        include: {
          hall: { select: { id: true, name: true, code: true } },
          reservations: {
            orderBy: { createdAt: 'desc' },
            take: 15,
            include: {
              timeSlot: { select: { name: true, startTime: true, endTime: true } },
              booking: {
                select: {
                  id: true,
                  bookingCode: true,
                  bookingStatus: true,
                  startDate: true,
                  endDate: true,
                  student: {
                    select: {
                      id: true,
                      fullName: true,
                      studentRegId: true,
                      email: true,
                    },
                  },
                  membership: {
                    select: { id: true, status: true, endDate: true },
                  },
                },
              },
            },
          },
        },
      });
      if (!seat) {
        return res.status(404).json({ success: false, message: 'Seat not found.' });
      }
      return res.json({ success: true, seat });
    } catch (err) {
      console.error('[AdminOps SeatDetails] Error:', err);
      return res
        .status(500)
        .json({ success: false, message: 'Failed to load seat details.' });
    }
  },
);

const seatActionSchema = z.object({
  action: z.enum([
    'SET_MAINTENANCE',
    'RESTORE_AVAILABLE',
    'TRANSFER_SEAT',
    'RELEASE_RESERVATION',
    'EXTEND_MEMBERSHIP',
  ]),
  targetSeatId: z.string().optional(),
  bookingId: z.string().optional(),
  extraDays: z.number().int().min(1).max(365).optional(),
  reason: z.string().trim().max(500).optional(),
});

/**
 * POST /api/admin/ops/seats/:seatId/action
 */
adminOpsRouter.post(
  '/seats/:seatId/action',
  async (req: Request, res: Response) => {
    try {
      if (!(await hasAdminPermission(req, 'manageSeats'))) {
        return res.status(403).json({
          success: false,
          message: 'Missing permission: manageSeats.',
        });
      }
      const seatId = String(req.params.seatId);
      const parsed = seatActionSchema.safeParse(req.body);
      if (!parsed.success) {
        return res
          .status(400)
          .json({ success: false, message: 'Invalid seat action request.' });
      }
      const d = parsed.data;
      const now = new Date();

      if (d.action === 'SET_MAINTENANCE') {
        const activeRes = await prisma.seatReservation.count({
          where: {
            seatId,
            status: 'ACTIVE',
            kind: 'CONFIRMED',
            OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
          },
        });
        if (activeRes > 0) {
          return res.status(409).json({
            success: false,
            message:
              'Cannot mark seat as maintenance while an active confirmed booking exists. Transfer the student first.',
          });
        }
        await prisma.seat.update({
          where: { id: seatId },
          data: { status: 'MAINTENANCE', maintenanceNote: d.reason ?? null },
        });
      } else if (d.action === 'RESTORE_AVAILABLE') {
        await prisma.seat.update({
          where: { id: seatId },
          data: { status: 'AVAILABLE', maintenanceNote: null },
        });
      } else if (d.action === 'RELEASE_RESERVATION' && d.bookingId) {
        await prisma.$transaction(async (tx) => {
          await tx.seatReservation.updateMany({
            where: { bookingId: d.bookingId, seatId, status: 'ACTIVE' },
            data: { status: 'RELEASED', releasedAt: now },
          });
          await tx.booking.update({
            where: { id: d.bookingId },
            data: {
              bookingStatus: 'CANCELLED',
              cancelledAt: now,
              cancellationReason: d.reason ?? 'Released by Admin',
            },
          });
          await tx.membership.updateMany({
            where: { bookingId: d.bookingId },
            data: { status: 'CANCELLED' },
          });
        });
      } else if (
        d.action === 'TRANSFER_SEAT' &&
        d.bookingId &&
        d.targetSeatId
      ) {
        const targetSeat = await prisma.seat.findUnique({
          where: { id: d.targetSeatId },
        });
        if (!targetSeat) {
          return res
            .status(404)
            .json({ success: false, message: 'Target seat not found.' });
        }
        const booking = await prisma.booking.findUnique({
          where: { id: d.bookingId },
          include: { hall: { select: { name: true } } },
        });
        if (!booking) {
          return res
            .status(404)
            .json({ success: false, message: 'Booking not found.' });
        }

        await prisma.$transaction(async (tx) => {
          await lockAndVerifySeatAvailability(tx, {
            seatId: targetSeat.id,
            hallId: targetSeat.hallId,
            timeSlotId: booking.timeSlotId,
            startDate: booking.startDate,
            endDate: booking.endDate,
            excludeBookingId: booking.id,
          });
          await tx.booking.update({
            where: { id: booking.id },
            data: {
              seatId: targetSeat.id,
              hallId: targetSeat.hallId,
              adminRemarks: d.reason ?? `Transferred to ${targetSeat.seatNumber}`,
            },
          });
          await tx.seatReservation.updateMany({
            where: { bookingId: booking.id, status: 'ACTIVE' },
            data: {
              seatId: targetSeat.id,
              hallId: targetSeat.hallId,
            },
          });
          await tx.membership.updateMany({
            where: { bookingId: booking.id },
            data: {
              seatId: targetSeat.id,
              hallId: targetSeat.hallId,
            },
          });
        });

        const targetHall = await prisma.hall.findUnique({
          where: { id: targetSeat.hallId },
          select: { name: true },
        });
        await createNotification({
          userId: booking.studentId,
          title: 'Seat / Hall Updated by Admin',
          message: `Your booking ${booking.bookingCode} has been moved to ${targetHall?.name || booking.hall.name}, Seat ${targetSeat.seatNumber}.`,
          type: 'SEAT_TRANSFERRED',
          linkUrl: '/student/bookings',
          bookingId: booking.id,
        });
      } else if (
        d.action === 'EXTEND_MEMBERSHIP' &&
        d.bookingId &&
        d.extraDays
      ) {
        const booking = await prisma.booking.findUnique({
          where: { id: d.bookingId },
          include: { hall: { select: { name: true } } },
        });
        if (!booking) {
          return res
            .status(404)
            .json({ success: false, message: 'Booking not found.' });
        }
        const newEnd = new Date(
          booking.endDate.getTime() + d.extraDays * 24 * 60 * 60 * 1000,
        );
        await prisma.$transaction(async (tx) => {
          await lockAndVerifySeatAvailability(tx, {
            seatId: booking.seatId,
            hallId: booking.hallId,
            timeSlotId: booking.timeSlotId,
            startDate: booking.startDate,
            endDate: newEnd,
            excludeBookingId: booking.id,
          });
          await tx.booking.update({
            where: { id: booking.id },
            data: { endDate: newEnd },
          });
          await tx.seatReservation.updateMany({
            where: { bookingId: booking.id, status: 'ACTIVE' },
            data: { endDate: newEnd },
          });
          await tx.membership.updateMany({
            where: { bookingId: booking.id },
            data: { endDate: newEnd },
          });
        });
      }

      await prisma.auditLog.create({
        data: {
          actorUserId: req.authUser!.id,
          action: `SEAT_${d.action}`,
          resourceType: 'Seat',
          resourceId: seatId,
          metadata: d,
        },
      });

      return res.json({ success: true, message: 'Seat action completed.' });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to execute seat action.';
      return res.status(409).json({ success: false, message: msg });
    }
  },
);

/**
 * GET /api/admin/ops/time-slots
 */
adminOpsRouter.get('/time-slots', async (_req: Request, res: Response) => {
  const timeSlots = await prisma.studyTimeSlot.findMany({
    orderBy: { displayOrder: 'asc' },
  });
  return res.json({ success: true, timeSlots });
});

const timeSlotSchema = z.object({
  name: z.string().trim().min(2).max(80),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  isFullDay: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

adminOpsRouter.post('/time-slots', async (req: Request, res: Response) => {
  if (!(await hasAdminPermission(req, 'manageHalls'))) {
    return res
      .status(403)
      .json({ success: false, message: 'Missing permission: manageHalls.' });
  }
  const parsed = timeSlotSchema.safeParse(req.body);
  if (!parsed.success) {
    return res
      .status(400)
      .json({ success: false, message: 'Invalid time slot data.' });
  }
  const slot = await prisma.studyTimeSlot.create({ data: parsed.data });
  return res.status(201).json({ success: true, timeSlot: slot });
});

adminOpsRouter.put('/time-slots/:id', async (req: Request, res: Response) => {
  if (!(await hasAdminPermission(req, 'manageHalls'))) {
    return res
      .status(403)
      .json({ success: false, message: 'Missing permission: manageHalls.' });
  }
  const parsed = timeSlotSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    return res
      .status(400)
      .json({ success: false, message: 'Invalid time slot data.' });
  }
  const slot = await prisma.studyTimeSlot.update({
    where: { id: String(req.params.id) },
    data: parsed.data,
  });
  return res.json({ success: true, timeSlot: slot });
});

/**
 * GET /api/admin/ops/plans
 */
adminOpsRouter.get('/plans', async (_req: Request, res: Response) => {
  const plans = await prisma.membershipPlan.findMany({
    orderBy: { displayOrder: 'asc' },
    include: {
      pricings: {
        include: {
          hall: { select: { id: true, name: true, code: true } },
          timeSlot: { select: { id: true, name: true } },
        },
      },
    },
  });
  return res.json({ success: true, plans });
});

const planSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).nullable().optional(),
  durationValue: z.number().int().min(1).max(365),
  durationUnit: z.enum(['DAYS', 'WEEKS', 'MONTHS', 'YEARS']),
  baseFeePaise: z.number().int().min(0).max(50_000_000),
  depositPaise: z.number().int().min(0).max(10_000_000).default(0),
  discountPaise: z.number().int().min(0).max(10_000_000).default(0),
  isActive: z.boolean().default(false),
  displayOrder: z.number().int().min(0).max(100).optional(),
  pricings: z
    .array(
      z.object({
        hallId: z.string().nullable().optional(),
        timeSlotId: z.string().nullable().optional(),
        feePaise: z.number().int().min(0),
        depositPaise: z.number().int().min(0).nullable().optional(),
      }),
    )
    .optional(),
});

adminOpsRouter.post('/plans', async (req: Request, res: Response) => {
  try {
    if (!(await hasAdminPermission(req, 'managePlans'))) {
      return res
        .status(403)
        .json({ success: false, message: 'Missing permission: managePlans.' });
    }
    const parsed = planSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: parsed.error.issues[0]?.message || 'Invalid plan details.',
      });
    }
    const d = parsed.data;
    if (d.isActive && d.baseFeePaise <= 0 && (!d.pricings || d.pricings.length === 0)) {
      return res.status(400).json({
        success: false,
        message: 'Configure a membership fee above ₹0 before activating a plan.',
      });
    }

    const plan = await prisma.$transaction(async (tx) => {
      const created = await tx.membershipPlan.create({
        data: {
          name: d.name,
          description: d.description ?? null,
          durationValue: d.durationValue,
          durationUnit: d.durationUnit,
          baseFeePaise: d.baseFeePaise,
          depositPaise: d.depositPaise,
          discountPaise: d.discountPaise,
          isActive: d.isActive,
          displayOrder: d.displayOrder ?? 10,
        },
      });
      if (d.pricings && d.pricings.length > 0) {
        await tx.planPricing.createMany({
          data: d.pricings.map((p) => ({
            planId: created.id,
            hallId: p.hallId || null,
            timeSlotId: p.timeSlotId || null,
            feePaise: p.feePaise,
            depositPaise: p.depositPaise ?? null,
          })),
        });
      }
      await tx.auditLog.create({
        data: {
          actorUserId: req.authUser!.id,
          action: 'PLAN_CREATED',
          resourceType: 'MembershipPlan',
          resourceId: created.id,
          metadata: {
            name: created.name,
            fee: created.baseFeePaise,
          },
        },
      });
      return created;
    });

    return res.status(201).json({ success: true, plan });
  } catch (err) {
    console.error('[AdminOps CreatePlan] Error:', err);
    return res
      .status(500)
      .json({ success: false, message: 'Failed to create membership plan.' });
  }
});

adminOpsRouter.put('/plans/:id', async (req: Request, res: Response) => {
  try {
    if (!(await hasAdminPermission(req, 'managePlans'))) {
      return res
        .status(403)
        .json({ success: false, message: 'Missing permission: managePlans.' });
    }
    const id = String(req.params.id);
    const parsed = planSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: parsed.error.issues[0]?.message || 'Invalid plan update.',
      });
    }
    const d = parsed.data;
    const existing = await prisma.membershipPlan.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Plan not found.' });
    }

    const effectiveFee = d.baseFeePaise ?? existing.baseFeePaise;
    const willActivate = d.isActive ?? existing.isActive;
    if (
      willActivate &&
      effectiveFee <= 0 &&
      (!d.pricings || d.pricings.length === 0)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Configure a membership fee above ₹0 before activating this plan.',
      });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const p = await tx.membershipPlan.update({
        where: { id },
        data: {
          ...(d.name !== undefined ? { name: d.name } : {}),
          ...(d.description !== undefined ? { description: d.description } : {}),
          ...(d.durationValue !== undefined
            ? { durationValue: d.durationValue }
            : {}),
          ...(d.durationUnit !== undefined
            ? { durationUnit: d.durationUnit }
            : {}),
          ...(d.baseFeePaise !== undefined
            ? { baseFeePaise: d.baseFeePaise }
            : {}),
          ...(d.depositPaise !== undefined
            ? { depositPaise: d.depositPaise }
            : {}),
          ...(d.discountPaise !== undefined
            ? { discountPaise: d.discountPaise }
            : {}),
          ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
          ...(d.displayOrder !== undefined
            ? { displayOrder: d.displayOrder }
            : {}),
        },
      });

      if (d.pricings) {
        await tx.planPricing.deleteMany({ where: { planId: id } });
        if (d.pricings.length > 0) {
          await tx.planPricing.createMany({
            data: d.pricings.map((pr) => ({
              planId: id,
              hallId: pr.hallId || null,
              timeSlotId: pr.timeSlotId || null,
              feePaise: pr.feePaise,
              depositPaise: pr.depositPaise ?? null,
            })),
          });
        }
      }

      await tx.auditLog.create({
        data: {
          actorUserId: req.authUser!.id,
          action: 'PLAN_UPDATED',
          resourceType: 'MembershipPlan',
          resourceId: id,
          metadata: {
            baseFeePaise: p.baseFeePaise,
            isActive: p.isActive,
          },
        },
      });
      return p;
    });

    return res.json({ success: true, plan: updated });
  } catch (err) {
    console.error('[AdminOps UpdatePlan] Error:', err);
    return res
      .status(500)
      .json({ success: false, message: 'Failed to update membership plan.' });
  }
});

/**
 * Payment Settings
 */
adminOpsRouter.get('/payment-settings', async (_req: Request, res: Response) => {
  const settings = await prisma.paymentSettings.upsert({
    where: { id: 'default' },
    update: {},
    create: { id: 'default' },
  });
  return res.json({
    success: true,
    settings: {
      ...settings,
      qrImageUrl: settings.qrStorageKey
        ? `/api/admin/ops/payment-settings/qr?v=${settings.updatedAt.getTime()}`
        : null,
    },
  });
});

const paymentSettingsSchema = z.object({
  upiId: z.string().trim().max(120).optional(),
  recipientName: z.string().trim().min(2).max(120).optional(),
  instructions: z.string().trim().max(1000).optional(),
  supportContact: z.string().trim().max(50).optional(),
  checkoutHoldMinutes: z.number().int().min(5).max(60).optional(),
  reviewExtensionHours: z.number().int().min(1).max(168).optional(),
  maxAdvanceBookingDays: z.number().int().min(1).max(180).optional(),
  globalDepositPaise: z.number().int().min(0).max(5_000_000).optional(),
  depositRefundable: z.boolean().optional(),
  cancellationPolicy: z.string().trim().max(1500).optional(),
  depositPolicy: z.string().trim().max(1500).optional(),
});

adminOpsRouter.put('/payment-settings', async (req: Request, res: Response) => {
  try {
    if (!(await hasAdminPermission(req, 'configureQr'))) {
      return res.status(403).json({
        success: false,
        message: 'Missing permission: configureQr.',
      });
    }
    const parsed = paymentSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message:
          parsed.error.issues[0]?.message || 'Invalid payment settings input.',
      });
    }

    const updated = await prisma.paymentSettings.upsert({
      where: { id: 'default' },
      update: {
        ...parsed.data,
        updatedById: req.authUser!.id,
      },
      create: {
        id: 'default',
        ...parsed.data,
        updatedById: req.authUser!.id,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorUserId: req.authUser!.id,
        action: 'PAYMENT_SETTINGS_UPDATED',
        resourceType: 'PaymentSettings',
        resourceId: 'default',
        metadata: {
          upiId: updated.upiId,
          checkoutHoldMinutes: updated.checkoutHoldMinutes,
          globalDepositPaise: updated.globalDepositPaise,
        },
      },
    });

    return res.json({ success: true, settings: updated });
  } catch (err) {
    console.error('[AdminOps PaymentSettings] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to update payment settings.',
    });
  }
});

adminOpsRouter.post(
  '/payment-settings/qr',
  upload.single('qr'),
  async (req: Request, res: Response) => {
    try {
      if (!(await hasAdminPermission(req, 'configureQr'))) {
        return res.status(403).json({
          success: false,
          message: 'Missing permission: configureQr.',
        });
      }
      if (!req.file) {
        return res
          .status(400)
          .json({ success: false, message: 'Please select a QR code image.' });
      }
      if (
        !['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(
          req.file.mimetype,
        ) ||
        !validateMagicBytes(req.file.buffer, req.file.mimetype)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid image file. Only JPG, PNG, and WebP are allowed.',
        });
      }

      const current = await prisma.paymentSettings.findUnique({
        where: { id: 'default' },
      });
      const ext = getExtFromMime(req.file.mimetype);
      const storageKey = await storePrivateObject({
        userId: 'default',
        kind: 'QR_CODE',
        buffer: req.file.buffer,
        mimeType: req.file.mimetype,
        extension: ext,
      });

      if (current?.qrStorageKey) {
        await deletePrivateObject(current.qrStorageKey).catch(() => {});
      }

      await prisma.paymentSettings.upsert({
        where: { id: 'default' },
        update: {
          qrStorageKey: storageKey,
          qrMimeType: req.file.mimetype,
          updatedById: req.authUser!.id,
        },
        create: {
          id: 'default',
          qrStorageKey: storageKey,
          qrMimeType: req.file.mimetype,
          updatedById: req.authUser!.id,
        },
      });

      return res.json({ success: true, qrStorageKey: storageKey });
    } catch (err) {
      console.error('[AdminOps UploadQR] Error:', err);
      return res
        .status(500)
        .json({ success: false, message: 'Failed to upload QR code.' });
    }
  },
);

adminOpsRouter.get('/payment-settings/qr', async (_req: Request, res: Response) => {
  const settings = await prisma.paymentSettings.findUnique({
    where: { id: 'default' },
  });
  if (!settings?.qrStorageKey) {
    return res.status(404).json({ success: false, message: 'No QR uploaded.' });
  }
  const buffer = await readPrivateObjectBuffer(settings.qrStorageKey);
  res.setHeader('Content-Type', settings.qrMimeType || 'image/png');
  return res.send(buffer);
});

adminOpsRouter.delete(
  '/payment-settings/qr',
  async (req: Request, res: Response) => {
    if (!(await hasAdminPermission(req, 'configureQr'))) {
      return res.status(403).json({
        success: false,
        message: 'Missing permission: configureQr.',
      });
    }
    const current = await prisma.paymentSettings.findUnique({
      where: { id: 'default' },
    });
    if (current?.qrStorageKey) {
      await deletePrivateObject(current.qrStorageKey).catch(() => {});
      await prisma.paymentSettings.update({
        where: { id: 'default' },
        data: {
          qrStorageKey: null,
          qrMimeType: null,
          updatedById: req.authUser!.id,
        },
      });
    }
    return res.json({ success: true });
  },
);

/**
 * GET /api/admin/ops/bookings
 */
adminOpsRouter.get('/bookings', async (req: Request, res: Response) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const hallId = typeof req.query.hallId === 'string' ? req.query.hallId : '';

    const bookings = await prisma.booking.findMany({
      where: {
        ...(status ? { bookingStatus: status as never } : {}),
        ...(hallId ? { hallId } : {}),
        ...(search
          ? {
              OR: [
                { bookingCode: { contains: search } },
                { student: { fullName: { contains: search } } },
                {
                  student: {
                    studentRegId: { contains: search },
                  },
                },
                { seat: { seatNumber: { contains: search } } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 150,
      include: {
        student: {
          select: { id: true, fullName: true, studentRegId: true, email: true },
        },
        hall: { select: { id: true, name: true, code: true } },
        seat: { select: { id: true, seatNumber: true } },
        timeSlot: { select: { id: true, name: true, startTime: true, endTime: true } },
        plan: { select: { id: true, name: true } },
        payments: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { id: true, status: true, method: true, amountPaise: true },
        },
        membership: { select: { id: true, status: true } },
      },
    });
    return res.json({ success: true, bookings });
  } catch (err) {
    console.error('[AdminOps Bookings] Error:', err);
    return res
      .status(500)
      .json({ success: false, message: 'Failed to load bookings.' });
  }
});

adminOpsRouter.get('/bookings/:id', async (req: Request, res: Response) => {
  const booking = await prisma.booking.findUnique({
    where: { id: String(req.params.id) },
    include: {
      student: {
        select: {
          id: true,
          fullName: true,
          studentRegId: true,
          email: true,
          studentProfile: {
            select: { mobileNumber: true, whatsappNumber: true, gender: true },
          },
        },
      },
      hall: true,
      seat: true,
      timeSlot: true,
      plan: true,
      payments: {
        orderBy: { createdAt: 'desc' },
        include: { proofs: { orderBy: { submittedAt: 'desc' } } },
      },
      membership: true,
      ticket: true,
      refunds: true,
    },
  });
  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking not found.' });
  }
  return res.json({ success: true, booking });
});

const offlineBookingSchema = z.object({
  studentId: z.string().min(1),
  hallId: z.string().min(1),
  seatId: z.string().min(1),
  timeSlotId: z.string().min(1),
  planId: z.string().min(1),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  paymentMethod: z.enum(['UPI_QR', 'CASH', 'BANK_TRANSFER', 'OTHER']),
  transactionRef: z.string().trim().max(120).optional(),
  paidAmountPaise: z.number().int().min(0).optional(),
  customDepositPaise: z.number().int().min(0).optional(),
  notes: z.string().trim().max(500).optional(),
});

/**
 * POST /api/admin/ops/bookings/offline
 */
adminOpsRouter.post('/bookings/offline', async (req: Request, res: Response) => {
  try {
    if (!(await hasAdminPermission(req, 'manageBookings'))) {
      return res.status(403).json({
        success: false,
        message: 'Missing permission: manageBookings.',
      });
    }
    const parsed = offlineBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message:
          parsed.error.issues[0]?.message || 'Invalid offline booking input.',
      });
    }
    const d = parsed.data;
    const startDate = parseCalendarDate(d.startDate);

    const pricing = await resolvePlanPricing({
      planId: d.planId,
      hallId: d.hallId,
      timeSlotId: d.timeSlotId,
    });
    const depositPaise = d.customDepositPaise ?? pricing.depositPaise;
    const totalPayablePaise = Math.max(
      0,
      pricing.baseFeePaise + depositPaise - pricing.discountPaise,
    );
    const paidAmount = d.paidAmountPaise ?? totalPayablePaise;
    const endDate = calculateMembershipEndDate(
      startDate,
      pricing.plan.durationValue,
      pricing.plan.durationUnit,
    );

    const todayIso = getKolkataTodayIso();
    const todayDate = parseCalendarDate(todayIso);
    const membershipStatus = startDate > todayDate ? 'UPCOMING' : 'ACTIVE';

    const result = await prisma.$transaction(async (tx) => {
      await lockAndVerifySeatAvailability(tx, {
        seatId: d.seatId,
        hallId: d.hallId,
        timeSlotId: d.timeSlotId,
        startDate,
        endDate,
      });

      const bookingCode = await generateBookingCode(tx);
      const receiptNumber = await generateReceiptNumber(tx);
      const ticketNumber = `SLT-${bookingCode.replace('SLB-', '')}`;

      const paymentStatusValue =
        paidAmount >= totalPayablePaise ? 'VERIFIED' : 'PARTIALLY_PAID';

      const booking = await tx.booking.create({
        data: {
          bookingCode,
          studentId: d.studentId,
          hallId: d.hallId,
          seatId: d.seatId,
          timeSlotId: d.timeSlotId,
          planId: d.planId,
          startDate,
          endDate,
          baseFeePaise: pricing.baseFeePaise,
          depositPaise,
          discountPaise: pricing.discountPaise,
          totalPayablePaise,
          paidPaise: paidAmount,
          bookingStatus: 'CONFIRMED',
          paymentStatus: paymentStatusValue,
          isOfflineBooking: true,
          createdByAdminId: req.authUser!.id,
          confirmedAt: new Date(),
          adminRemarks: d.notes ?? 'Offline desk booking',
          pricingSnapshot: {
            baseFeePaise: pricing.baseFeePaise,
            depositPaise,
            discountPaise: pricing.discountPaise,
            totalPayablePaise,
          },
        },
      });

      await tx.seatReservation.create({
        data: {
          bookingId: booking.id,
          seatId: d.seatId,
          hallId: d.hallId,
          timeSlotId: d.timeSlotId,
          startDate,
          endDate,
          kind: 'CONFIRMED',
          status: 'ACTIVE',
        },
      });

      const payment = await tx.payment.create({
        data: {
          bookingId: booking.id,
          userId: d.studentId,
          amountPaise: paidAmount,
          method: d.paymentMethod,
          status: paymentStatusValue,
          transactionRef: d.transactionRef || null,
          receiptNumber,
          verifiedById: req.authUser!.id,
          verifiedAt: new Date(),
          remarks: d.notes ?? 'Offline payment verified at desk',
        },
      });

      const membership = await tx.membership.create({
        data: {
          userId: d.studentId,
          bookingId: booking.id,
          hallId: d.hallId,
          seatId: d.seatId,
          timeSlotId: d.timeSlotId,
          planId: d.planId,
          startDate,
          endDate,
          depositPaise,
          status: membershipStatus,
        },
      });

      if (depositPaise > 0) {
        await tx.depositTransaction.create({
          data: {
            userId: d.studentId,
            bookingId: booking.id,
            amountPaise: depositPaise,
            status: 'COLLECTED',
            processedById: req.authUser!.id,
          },
        });
      }

      await tx.bookingTicket.create({
        data: {
          ticketNumber,
          bookingId: booking.id,
          qrPayload: crypto
            .createHash('sha256')
            .update(`${ticketNumber}:${bookingCode}:${d.studentId}`)
            .digest('hex')
            .slice(0, 24),
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: req.authUser!.id,
          targetUserId: d.studentId,
          action: 'OFFLINE_BOOKING_CREATED',
          resourceType: 'Booking',
          resourceId: booking.id,
          metadata: { bookingCode, receiptNumber },
        },
      });

      return { booking, payment, membership };
    });

    await createNotification({
      userId: d.studentId,
      title: 'Seat Booking Confirmed',
      message: `Your offline seat booking (${result.booking.bookingCode}) has been confirmed by library administration.`,
      type: 'BOOKING_CONFIRMED',
      linkUrl: '/student/bookings',
    });

    return res.status(201).json({ success: true, ...result });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Failed to create offline booking.';
    return res.status(409).json({ success: false, message: msg });
  }
});

/**
 * Dedicated Admin Payment Approvals Endpoints
 */
adminOpsRouter.get('/payment-approvals/count', async (_req: Request, res: Response) => {
  const pendingCount = await prisma.payment.count({
    where: {
      deletedAt: null,
      status: { in: ['PROOF_SUBMITTED', 'UNDER_VERIFICATION', 'PARTIALLY_PAID'] },
    },
  });
  return res.json({ success: true, pendingCount });
});

adminOpsRouter.get('/payment-approvals', async (req: Request, res: Response) => {
  try {
    const tab = typeof req.query.tab === 'string' ? req.query.tab : 'pending';
    const search =
      typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const hallId = typeof req.query.hallId === 'string' ? req.query.hallId : '';
    const method = typeof req.query.method === 'string' ? req.query.method : '';
    const from = typeof req.query.from === 'string' ? req.query.from : '';
    const to = typeof req.query.to === 'string' ? req.query.to : '';

    const [
      totalRequests,
      pendingApprovals,
      approvedPayments,
      rejectedPayments,
      cashRequests,
      upiRequests,
    ] = await Promise.all([
      prisma.payment.count({ where: { deletedAt: null } }),
      prisma.payment.count({
        where: {
          deletedAt: null,
          status: {
            in: ['PROOF_SUBMITTED', 'UNDER_VERIFICATION', 'PARTIALLY_PAID'],
          },
        },
      }),
      prisma.payment.count({ where: { deletedAt: null, status: 'VERIFIED' } }),
      prisma.payment.count({ where: { deletedAt: null, status: 'REJECTED' } }),
      prisma.payment.count({ where: { deletedAt: null, method: 'CASH' } }),
      prisma.payment.count({ where: { deletedAt: null, method: 'UPI_QR' } }),
    ]);

    const statusFilter =
      tab === 'pending'
        ? { in: ['PROOF_SUBMITTED', 'UNDER_VERIFICATION', 'PARTIALLY_PAID'] as never[] }
        : tab === 'approved'
          ? 'VERIFIED'
          : tab === 'rejected'
            ? 'REJECTED'
            : undefined;

    const payments = await prisma.payment.findMany({
      where: {
        deletedAt: null,
        ...(statusFilter ? { status: statusFilter as never } : {}),
        ...(method ? { method: method as never } : {}),
        ...(hallId ? { booking: { hallId } } : {}),
        ...(from || to
          ? {
              createdAt: {
                ...(from ? { gte: new Date(`${from}T00:00:00+05:30`) } : {}),
                ...(to ? { lte: new Date(`${to}T23:59:59+05:30`) } : {}),
              },
            }
          : {}),
        ...(search
          ? {
              OR: [
                { transactionRef: { contains: search } },
                { cashReceiptNo: { contains: search } },
                { receiptNumber: { contains: search } },
                { booking: { bookingCode: { contains: search } } },
                { user: { fullName: { contains: search } } },
                { user: { studentRegId: { contains: search } } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 150,
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            studentRegId: true,
            email: true,
            documents: {
              where: { kind: 'PHOTO' },
              select: { storageKey: true, mimeType: true },
              take: 1,
            },
          },
        },
        booking: {
          select: {
            id: true,
            bookingCode: true,
            bookingStatus: true,
            startDate: true,
            endDate: true,
            pricingSnapshot: true,
            hall: { select: { id: true, name: true, code: true } },
            seat: { select: { id: true, seatNumber: true } },
            plan: { select: { name: true } },
            membership: { select: { id: true, status: true, endDate: true } },
          },
        },
        proofs: { select: { id: true, originalName: true, mimeType: true } },
      },
    });

    const enriched = await Promise.all(
      payments.map(async (p) => {
        const photoDoc = p.user.documents[0];
        const photoUrl = photoDoc
          ? await getSignedObjectUrl(photoDoc.storageKey, photoDoc.mimeType, 300)
          : null;
        return {
          ...p,
          user: {
            id: p.user.id,
            fullName: p.user.fullName,
            studentRegId: p.user.studentRegId,
            email: p.user.email,
            photoUrl,
          },
        };
      }),
    );

    return res.json({
      success: true,
      summary: {
        totalRequests,
        pendingApprovals,
        approvedPayments,
        rejectedPayments,
        cashRequests,
        upiRequests,
      },
      payments: enriched,
    });
  } catch (err) {
    console.error('[AdminOps PaymentApprovals] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load payment approvals.',
    });
  }
});

adminOpsRouter.get(
  '/payment-approvals/:paymentId',
  async (req: Request, res: Response) => {
    try {
      const payment = await prisma.payment.findUnique({
        where: { id: String(req.params.paymentId) },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              studentRegId: true,
              email: true,
              studentProfile: {
                select: { mobileNumber: true, whatsappNumber: true, gender: true },
              },
              documents: {
                where: { kind: 'PHOTO' },
                select: { storageKey: true, mimeType: true },
                take: 1,
              },
            },
          },
          verifiedBy: { select: { fullName: true, email: true } },
          booking: {
            include: {
              hall: true,
              seat: true,
              timeSlot: true,
              plan: true,
            },
          },
          proofs: { orderBy: { submittedAt: 'desc' } },
        },
      });
      if (!payment) {
        return res
          .status(404)
          .json({ success: false, message: 'Payment request not found.' });
      }
      const photoDoc = payment.user.documents[0];
      const photoUrl = photoDoc
        ? await getSignedObjectUrl(photoDoc.storageKey, photoDoc.mimeType, 300)
        : null;

      return res.json({
        success: true,
        payment: {
          ...payment,
          user: {
            id: payment.user.id,
            fullName: payment.user.fullName,
            studentRegId: payment.user.studentRegId,
            email: payment.user.email,
            studentProfile: payment.user.studentProfile,
            photoUrl,
          },
        },
      });
    } catch (err) {
      console.error('[AdminOps PaymentApprovalDetail] Error:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to load payment request details.',
      });
    }
  },
);

/**
 * Admin Renewal Requests Queue
 */
adminOpsRouter.get('/renewals', async (_req: Request, res: Response) => {
  const bookings = await prisma.booking.findMany({
    orderBy: { createdAt: 'desc' },
    take: 150,
    include: {
      student: {
        select: { id: true, fullName: true, studentRegId: true, email: true },
      },
      hall: { select: { id: true, name: true, code: true } },
      seat: { select: { id: true, seatNumber: true } },
      plan: { select: { id: true, name: true, durationValue: true, durationUnit: true } },
      payments: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        include: { proofs: true },
      },
    },
  });

  const renewals = bookings.filter((b) => {
    const snap = b.pricingSnapshot as Record<string, unknown> | null;
    return Boolean(snap?.isRenewal);
  });

  return res.json({ success: true, renewals });
});

/**
 * Payment Management & Verification
 */
adminOpsRouter.get('/payments', async (req: Request, res: Response) => {
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  const payments = await prisma.payment.findMany({
    where: {
      deletedAt: null,
      ...(status ? { status: status as never } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 150,
    include: {
      user: {
        select: { id: true, fullName: true, studentRegId: true, email: true },
      },
      booking: {
        include: {
          hall: { select: { name: true } },
          seat: { select: { seatNumber: true } },
          timeSlot: { select: { name: true } },
          plan: { select: { name: true } },
        },
      },
      proofs: true,
    },
  });
  return res.json({ success: true, payments });
});

adminOpsRouter.get('/payments/pending', async (_req: Request, res: Response) => {
  const payments = await prisma.payment.findMany({
    where: {
      deletedAt: null,
      status: {
        in: ['PROOF_SUBMITTED', 'UNDER_VERIFICATION', 'PARTIALLY_PAID'],
      },
    },
    orderBy: { createdAt: 'asc' },
    include: {
      user: {
        select: { id: true, fullName: true, studentRegId: true, email: true },
      },
      booking: {
        include: {
          hall: { select: { name: true } },
          seat: { select: { seatNumber: true } },
          timeSlot: { select: { name: true } },
          plan: { select: { name: true } },
        },
      },
      proofs: true,
    },
  });
  return res.json({ success: true, payments });
});

adminOpsRouter.get(
  '/payments/:paymentId/proof',
  async (req: Request, res: Response) => {
    const paymentId = String(req.params.paymentId);
    const requestedProofId =
      typeof req.query.proofId === 'string' && req.query.proofId.trim()
        ? req.query.proofId.trim()
        : undefined;
    const proof = await prisma.paymentProof.findFirst({
      where: {
        paymentId,
        ...(requestedProofId ? { id: requestedProofId } : {}),
      },
      orderBy: { submittedAt: 'desc' },
    });
    if (!proof) {
      return res
        .status(404)
        .json({ success: false, message: 'No payment proof uploaded.' });
    }
    try {
      const buf = await readPrivateObjectBuffer(proof.storageKey);
      const rawMime = (proof.mimeType || 'application/octet-stream').trim();
      const contentType =
        rawMime.toLowerCase() === 'image/jpg' ? 'image/jpeg' : rawMime;
      const safeName = (proof.originalName || 'payment-proof')
        .replace(/["\r\n\\]/g, '_')
        .slice(0, 150);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (req.query.download === '1') {
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${safeName}"`,
        );
      } else {
        res.setHeader(
          'Content-Disposition',
          `inline; filename="${safeName}"`,
        );
      }
      return res.send(buf);
    } catch (err) {
      console.error('[AdminOps PaymentProof] Failed to read proof object:', err);
      return res.status(404).json({
        success: false,
        message: 'Payment proof file could not be retrieved.',
      });
    }
  },
);

const verifyDepositSchema = z.object({
  status: z.enum(['VERIFIED', 'REJECTED', 'EXEMPTED']),
  amountPaise: z.number().int().min(0).optional(),
  paymentDate: z.string().optional(),
  paymentMethod: z.enum(['CASH', 'UPI_QR', 'BANK_TRANSFER', 'OTHER']).optional(),
  remarks: z.string().trim().max(400).optional(),
});

const confirmSeatWithDepositSchema = z.object({
  amountPaise: z.number().int().min(0),
  decision: z.enum(['VERIFIED', 'REJECTED', 'EXEMPTED']).optional(),
  remarks: z.string().trim().max(400).optional(),
});

adminOpsRouter.post(
  '/bookings/:bookingId/verify-deposit',
  async (req: Request, res: Response) => {
    try {
      if (
        !(await hasAdminPermission(req, 'verifyPayments')) &&
        !(await hasAdminPermission(req, 'manageBookings'))
      ) {
        return res.status(403).json({
          success: false,
          message: 'Missing permission to verify refundable deposits.',
        });
      }

      const parsed = verifyDepositSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return res.status(400).json({
          success: false,
          message: 'Invalid deposit verification details.',
        });
      }

      const booking = await prisma.booking.findUnique({
        where: { id: String(req.params.bookingId) },
        include: {
          hall: { select: { name: true } },
          seat: { select: { seatNumber: true } },
          plan: { select: { depositPaise: true } },
        },
      });
      if (!booking) {
        return res
          .status(404)
          .json({ success: false, message: 'Booking not found.' });
      }
      if (booking.admissionType !== 'OLD_ADMISSION') {
        return res.status(400).json({
          success: false,
          message:
            'Offline deposit verification is only applicable to Old Admission bookings.',
        });
      }

      const now = new Date();
      const { status, amountPaise, paymentDate, paymentMethod, remarks } =
        parsed.data;

      if (status === 'VERIFIED') {
        const settings = await prisma.paymentSettings.findUnique({
          where: { id: 'default' },
        });
        const fallbackDepositPaise =
          booking.plan.depositPaise > 0
            ? booking.plan.depositPaise
            : (settings?.globalDepositPaise ?? 0);
        const verifiedPaise =
          typeof amountPaise === 'number'
            ? amountPaise
            : fallbackDepositPaise;

        if (verifiedPaise === 0) {
          const nextTotalPayablePaise = Math.max(
            0,
            booking.baseFeePaise +
              booking.extraChargesPaise -
              booking.discountPaise,
          );
          const nextPaymentStatus =
            booking.paidPaise >= nextTotalPayablePaise
              ? 'VERIFIED'
              : booking.paymentStatus;

          await prisma.$transaction(async (tx) => {
            await tx.booking.update({
              where: { id: booking.id },
              data: {
                depositVerificationStatus: 'EXEMPTED',
                verifiedDepositPaise: 0,
                depositPaise: 0,
                totalPayablePaise: nextTotalPayablePaise,
                paymentStatus: nextPaymentStatus,
                depositVerifiedAt: now,
                depositVerifiedById: req.authUser!.id,
                depositVerificationNote: remarks ?? null,
                depositPaidMethod: null,
                depositPaidDate: null,
              },
            });

            await tx.user.update({
              where: { id: booking.studentId },
              data: {
                depositExempted: true,
                depositExemptedAt: now,
                depositExemptedById: req.authUser!.id,
                depositExemptionNote: remarks ?? null,
              },
            });

            await tx.auditLog.create({
              data: {
                actorUserId: req.authUser!.id,
                targetUserId: booking.studentId,
                action: 'ADMIN_DEPOSIT_EXEMPTED',
                resourceType: 'Booking',
                resourceId: booking.id,
                metadata: {
                  bookingCode: booking.bookingCode,
                  requiredDepositPaise: 0,
                  remarks: remarks ?? null,
                },
              },
            });
          });

          await createNotification({
            userId: booking.studentId,
            title: 'Refundable Deposit Exempted',
            message: `No refundable deposit payment is required for ${booking.bookingCode}${remarks ? `. Note: ${remarks}` : '.'}`,
            type: 'PAYMENT_VERIFIED',
            linkUrl: '/student/bookings',
            bookingId: booking.id,
            eventKey: `deposit-exempted:${booking.id}:${now.getTime()}`,
          });

          return res.json({
            success: true,
            message: 'Refundable deposit exempted (₹0) successfully.',
          });
        }

        const nextTotalPayablePaise = Math.max(
          0,
          booking.baseFeePaise +
            booking.extraChargesPaise -
            booking.discountPaise,
        );
        const nextPaymentStatus =
          booking.paidPaise >= nextTotalPayablePaise
            ? 'VERIFIED'
            : booking.paymentStatus;

        await prisma.$transaction(async (tx) => {
          await tx.booking.update({
            where: { id: booking.id },
            data: {
              depositVerificationStatus: 'VERIFIED',
              verifiedDepositPaise: verifiedPaise,
              depositPaise: 0,
              totalPayablePaise: nextTotalPayablePaise,
              paymentStatus: nextPaymentStatus,
              depositVerifiedAt: now,
              depositVerifiedById: req.authUser!.id,
              depositVerificationNote: remarks ?? null,
              depositPaidMethod: paymentMethod ?? 'CASH',
              depositPaidDate: paymentDate ? new Date(paymentDate) : null,
            },
          });

          await tx.user.update({
            where: { id: booking.studentId },
            data: {
              depositExempted: false,
            },
          });

          const existingDeposit = await tx.depositTransaction.findFirst({
            where: { bookingId: booking.id, status: 'COLLECTED' },
          });
          if (!existingDeposit) {
            await tx.depositTransaction.create({
              data: {
                userId: booking.studentId,
                bookingId: booking.id,
                amountPaise: verifiedPaise,
                status: 'COLLECTED',
                processedById: req.authUser!.id,
                remarks:
                  remarks ||
                  `Verified previous deposit (${paymentMethod ?? 'CASH'}${paymentDate ? ` on ${paymentDate}` : ''}) for Old Admission`,
              },
            });
          } else if (existingDeposit.amountPaise !== verifiedPaise || remarks) {
            await tx.depositTransaction.update({
              where: { id: existingDeposit.id },
              data: {
                amountPaise: verifiedPaise,
                processedById: req.authUser!.id,
                remarks:
                  remarks ||
                  existingDeposit.remarks ||
                  `Verified previous deposit (${paymentMethod ?? 'CASH'}${paymentDate ? ` on ${paymentDate}` : ''}) for Old Admission`,
              },
            });
          }

          await tx.auditLog.create({
            data: {
              actorUserId: req.authUser!.id,
              targetUserId: booking.studentId,
              action: 'ADMIN_OFFLINE_DEPOSIT_VERIFIED',
              resourceType: 'Booking',
              resourceId: booking.id,
              metadata: {
                bookingCode: booking.bookingCode,
                verifiedPaise,
                paymentMethod: paymentMethod ?? 'CASH',
                paymentDate: paymentDate ?? null,
                remarks: remarks ?? null,
              },
            },
          });
        });

        await createNotification({
          userId: booking.studentId,
          title: 'Previous Refundable Deposit Verified',
          message: `Your previous refundable deposit for ${booking.hall.name}, Seat ${booking.seat.seatNumber} (${booking.bookingCode}) has been verified by the administrator.`,
          type: 'PAYMENT_VERIFIED',
          linkUrl: '/student/bookings',
          bookingId: booking.id,
          eventKey: `deposit-verified:${booking.id}:${now.getTime()}`,
        });

        return res.json({
          success: true,
          message: 'Refundable deposit verified successfully.',
        });
      }

      // REJECTED or EXEMPTED: Inform Student without auto-confirming or cancelling
      const settings = await prisma.paymentSettings.findUnique({
        where: { id: 'default' },
      });
      const fallbackDepositPaise =
        booking.plan.depositPaise > 0
          ? booking.plan.depositPaise
          : (settings?.globalDepositPaise ?? 0);
      const requiredDepositPaise =
        typeof amountPaise === 'number' && amountPaise >= 0
          ? amountPaise
          : fallbackDepositPaise;

      const isExempted = status === 'EXEMPTED' || requiredDepositPaise === 0;
      const effectiveDepositPaise = isExempted ? 0 : requiredDepositPaise;
      const nextVerificationStatus = isExempted ? 'EXEMPTED' : 'REJECTED';

      await prisma.$transaction([
        prisma.booking.update({
          where: { id: booking.id },
          data: {
            depositVerificationStatus: nextVerificationStatus,
            depositVerifiedAt: now,
            depositVerifiedById: req.authUser!.id,
            depositVerificationNote: remarks ?? null,
            depositPaise: effectiveDepositPaise,
            totalPayablePaise: Math.max(
              0,
              booking.baseFeePaise +
                booking.extraChargesPaise +
                effectiveDepositPaise -
                booking.discountPaise,
            ),
          },
        }),
        prisma.user.update({
          where: { id: booking.studentId },
          data: isExempted
            ? {
                depositExempted: true,
                depositExemptedAt: now,
                depositExemptedById: req.authUser!.id,
                depositExemptionNote: remarks ?? null,
              }
            : {
                depositExempted: false,
              },
        }),
        prisma.auditLog.create({
          data: {
            actorUserId: req.authUser!.id,
            targetUserId: booking.studentId,
            action: isExempted
              ? 'ADMIN_DEPOSIT_EXEMPTED'
              : 'ADMIN_OFFLINE_DEPOSIT_REJECTED',
            resourceType: 'Booking',
            resourceId: booking.id,
            metadata: {
              bookingCode: booking.bookingCode,
              requiredDepositPaise: effectiveDepositPaise,
              remarks: remarks ?? null,
            },
          },
        }),
      ]);

      await createNotification({
        userId: booking.studentId,
        title: isExempted
          ? 'Refundable Deposit Exempted'
          : 'Refundable Deposit Payment Required',
        message: isExempted
          ? `No refundable deposit payment is required for ${booking.bookingCode}${remarks ? `. Note: ${remarks}` : '.'}`
          : `Your previous offline deposit could not be verified for ${booking.bookingCode}. Please pay the refundable deposit of ₹${(effectiveDepositPaise / 100).toLocaleString('en-IN')}${remarks ? `. Note: ${remarks}` : '.'}`,
        type: isExempted ? 'PAYMENT_VERIFIED' : 'ADDITIONAL_INFO_REQUIRED',
        linkUrl: '/student/bookings',
        bookingId: booking.id,
        eventKey: `${isExempted ? 'deposit-exempted' : 'deposit-rejected'}:${booking.id}:${now.getTime()}`,
      });

      return res.json({
        success: true,
        message: 'Student has been notified successfully.',
      });
    } catch (err) {
      console.error('[Admin Verify Deposit] Error:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to update deposit verification.',
      });
    }
  },
);

adminOpsRouter.post(
  '/bookings/:bookingId/confirm-seat',
  async (req: Request, res: Response) => {
    try {
      if (
        !(await hasAdminPermission(req, 'verifyPayments')) &&
        !(await hasAdminPermission(req, 'manageBookings'))
      ) {
        return res.status(403).json({
          success: false,
          message: 'Missing permission to confirm seat bookings.',
        });
      }

      const parsed = confirmSeatWithDepositSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return res.status(400).json({
          success: false,
          message: 'Please enter a valid refundable deposit amount (₹0 or greater).',
        });
      }

      const { amountPaise, decision, remarks } = parsed.data;
      const bookingId = String(req.params.bookingId);
      const booking = await prisma.booking.findUnique({
        where: { id: bookingId },
        include: {
          hall: { select: { name: true } },
          seat: { select: { seatNumber: true } },
          membership: { select: { id: true } },
          payments: {
            where: { deletedAt: null },
            orderBy: { createdAt: 'desc' },
          },
        },
      });

      if (!booking) {
        return res
          .status(404)
          .json({ success: false, message: 'Booking not found.' });
      }
      if (booking.bookingStatus === 'CONFIRMED' && booking.membership) {
        return res.status(409).json({
          success: false,
          message: 'This seat booking is already confirmed.',
        });
      }

      const requiredMembershipPaise = Math.max(
        0,
        booking.baseFeePaise + booking.extraChargesPaise - booking.discountPaise,
      );
      const verifiedPayments = booking.payments.filter(
        (p) => p.status === 'VERIFIED',
      );
      const alreadyVerifiedPaise = verifiedPayments.reduce(
        (sum, p) => sum + p.amountPaise,
        0,
      );
      const pendingPayment = booking.payments.find((p) =>
        ['PROOF_SUBMITTED', 'UNDER_VERIFICATION', 'PARTIALLY_PAID'].includes(
          p.status,
        ),
      );
      const totalAvailablePaise =
        alreadyVerifiedPaise + (pendingPayment?.amountPaise ?? 0);

      if (totalAvailablePaise < requiredMembershipPaise) {
        return res.status(400).json({
          success: false,
          message:
            'Membership fee and applicable extra-day charges must be paid and verified before confirming the seat.',
        });
      }

      const isExempted = decision === 'EXEMPTED' || amountPaise === 0;
      const isAlreadyPaid = !isExempted && decision === 'VERIFIED';
      const now = new Date();
      const todayIso = getKolkataTodayIso();
      const todayDate = parseCalendarDate(todayIso);
      const membershipStatus =
        booking.startDate > todayDate ? 'UPCOMING' : 'ACTIVE';

      await prisma.$transaction(async (tx) => {
        await lockAndVerifySeatAvailability(tx, {
          seatId: booking.seatId,
          hallId: booking.hallId,
          timeSlotId: booking.timeSlotId,
          startDate: booking.startDate,
          endDate: booking.endDate,
          excludeBookingId: booking.id,
        });

        let finalPaidPaise = alreadyVerifiedPaise;
        if (pendingPayment && alreadyVerifiedPaise < requiredMembershipPaise) {
          const recNo =
            pendingPayment.receiptNumber || (await generateReceiptNumber(tx));
          const claimed = await tx.payment.updateMany({
            where: {
              id: pendingPayment.id,
              status: { not: 'VERIFIED' },
              deletedAt: null,
            },
            data: {
              status: 'VERIFIED',
              receiptNumber: recNo,
              verifiedById: req.authUser!.id,
              verifiedAt: now,
              remarks: remarks ?? pendingPayment.remarks ?? null,
            },
          });
          if (claimed.count === 0) {
            throw new Error('Payment was already verified concurrently.');
          }
          finalPaidPaise += pendingPayment.amountPaise;
        }

        const effectiveBookingDepositPaise =
          isExempted || isAlreadyPaid ? 0 : amountPaise;
        const finalTotalPayablePaise =
          requiredMembershipPaise + effectiveBookingDepositPaise;
        const nextDepositStatus = isExempted
          ? 'EXEMPTED'
          : isAlreadyPaid
            ? 'VERIFIED'
            : 'REJECTED';
        const nextPaymentStatus =
          finalPaidPaise >= finalTotalPayablePaise ? 'VERIFIED' : 'PARTIALLY_PAID';

        await tx.booking.update({
          where: { id: booking.id },
          data: {
            bookingStatus: 'CONFIRMED',
            paymentStatus: nextPaymentStatus,
            paidPaise: finalPaidPaise,
            depositPaise: effectiveBookingDepositPaise,
            verifiedDepositPaise: isAlreadyPaid ? amountPaise : isExempted ? 0 : booking.verifiedDepositPaise,
            totalPayablePaise: finalTotalPayablePaise,
            depositVerificationStatus: nextDepositStatus,
            depositVerifiedAt: now,
            depositVerifiedById: req.authUser!.id,
            depositVerificationNote: remarks ?? null,
            confirmedAt: booking.confirmedAt ?? now,
            adminRemarks: remarks ?? booking.adminRemarks ?? null,
          },
        });

        if (isAlreadyPaid && amountPaise > 0) {
          const existingDep = await tx.depositTransaction.findFirst({
            where: { bookingId: booking.id, status: 'COLLECTED' },
          });
          if (!existingDep) {
            await tx.depositTransaction.create({
              data: {
                userId: booking.studentId,
                bookingId: booking.id,
                amountPaise,
                status: 'COLLECTED',
                processedById: req.authUser!.id,
                remarks:
                  remarks ||
                  'Verified previous refundable deposit during seat confirmation',
              },
            });
          }
        }

        await tx.user.update({
          where: { id: booking.studentId },
          data: isExempted
            ? {
                depositExempted: true,
                depositExemptedAt: now,
                depositExemptedById: req.authUser!.id,
                depositExemptionNote: remarks ?? null,
              }
            : {
                depositExempted: false,
              },
        });

        await ensureConfirmedSeatReservation(tx, booking);

        const existingMembership = await tx.membership.findUnique({
          where: { bookingId: booking.id },
        });
        if (!existingMembership) {
          await tx.membership.create({
            data: {
              userId: booking.studentId,
              bookingId: booking.id,
              hallId: booking.hallId,
              seatId: booking.seatId,
              timeSlotId: booking.timeSlotId,
              planId: booking.planId,
              startDate: booking.startDate,
              endDate: booking.endDate,
              depositPaise: amountPaise,
              depositCarriedForward: false,
              status: membershipStatus,
            },
          });
        }

        const existingTicket = await tx.bookingTicket.findUnique({
          where: { bookingId: booking.id },
        });
        if (!existingTicket) {
          const ticketNumber = `SLT-${booking.bookingCode.replace('SLB-', '')}`;
          await tx.bookingTicket.create({
            data: {
              ticketNumber,
              bookingId: booking.id,
              qrPayload: crypto
                .createHash('sha256')
                .update(
                  `${ticketNumber}:${booking.bookingCode}:${booking.studentId}`,
                )
                .digest('hex')
                .slice(0, 24),
            },
          });
        }

        await tx.auditLog.create({
          data: {
            actorUserId: req.authUser!.id,
            targetUserId: booking.studentId,
            action: isExempted
              ? 'ADMIN_CONFIRM_SEAT_EXEMPT_DEPOSIT'
              : 'ADMIN_CONFIRM_SEAT_PENDING_DEPOSIT',
            resourceType: 'Booking',
            resourceId: booking.id,
            metadata: {
              bookingCode: booking.bookingCode,
              depositAmountPaise: amountPaise,
              finalPaidPaise,
              remarks: remarks ?? null,
            },
          },
        });
      });

      await createNotification({
        userId: booking.studentId,
        title: 'Seat Confirmed',
        message: isExempted
          ? `Your seat ${booking.seat.seatNumber} in ${booking.hall.name} (${booking.bookingCode}) is confirmed! No refundable deposit payment is required.`
          : `Your seat ${booking.seat.seatNumber} in ${booking.hall.name} (${booking.bookingCode}) is confirmed! Your refundable deposit of ₹${(amountPaise / 100).toLocaleString('en-IN')} remains pending and can be paid from your dashboard.`,
        type: 'BOOKING_CONFIRMED',
        linkUrl: '/student/dashboard',
        bookingId: booking.id,
        eventKey: `seat-confirmed-flexible-deposit:${booking.id}`,
      });

      return res.json({
        success: true,
        message: isExempted
          ? 'Seat confirmed with ₹0 exempted refundable deposit.'
          : `Seat confirmed! Outstanding deposit of ₹${(amountPaise / 100).toLocaleString('en-IN')} remains pending for later payment.`,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to confirm seat.';
      return res.status(409).json({ success: false, message: msg });
    }
  },
);

adminOpsRouter.post(
  '/payments/:paymentId/verify',
  async (req: Request, res: Response) => {
    try {
      if (!(await hasAdminPermission(req, 'verifyPayments'))) {
        return res.status(403).json({
          success: false,
          message: 'Missing permission: verifyPayments.',
        });
      }
      const paymentId = String(req.params.paymentId);
      const remarks =
        typeof req.body?.remarks === 'string' ? req.body.remarks.trim() : null;

      const payment = await prisma.payment.findUnique({
        where: { id: paymentId },
        include: {
          booking: {
            include: {
              hall: { select: { name: true } },
              seat: { select: { seatNumber: true } },
            },
          },
        },
      });
      if (!payment) {
        return res
          .status(404)
          .json({ success: false, message: 'Payment record not found.' });
      }
      if (payment.status === 'VERIFIED') {
        return res
          .status(409)
          .json({ success: false, message: 'Payment is already verified.' });
      }
      if (
        payment.booking.admissionType === 'OLD_ADMISSION' &&
        payment.booking.depositVerificationStatus === 'PENDING'
      ) {
        return res.status(400).json({
          success: false,
          message:
            'Please verify the student’s previous refundable deposit (Deposit Already Paid or Deposit Not Paid) before confirming this booking.',
        });
      }

      if (payment.transactionRef) {
        const duplicate = await prisma.payment.findFirst({
          where: {
            id: { not: payment.id },
            transactionRef: payment.transactionRef,
            status: 'VERIFIED',
          },
        });
        if (duplicate) {
          return res.status(409).json({
            success: false,
            message: `Duplicate UTR / Transaction reference (${payment.transactionRef}) already used on another verified payment.`,
          });
        }
      }

      const todayIso = getKolkataTodayIso();
      const todayDate = parseCalendarDate(todayIso);
      const membershipStatus =
        payment.booking.startDate > todayDate ? 'UPCOMING' : 'ACTIVE';

      const {
        recNo: receiptNumber,
        confirmed,
        outstandingBalancePaise,
      } = await prisma.$transaction(async (tx) => {
        await lockAndVerifySeatAvailability(tx, {
          seatId: payment.booking.seatId,
          hallId: payment.booking.hallId,
          timeSlotId: payment.booking.timeSlotId,
          startDate: payment.booking.startDate,
          endDate: payment.booking.endDate,
          excludeBookingId: payment.bookingId,
        });

        const recNo = payment.receiptNumber || (await generateReceiptNumber(tx));
        const claimed = await tx.payment.updateMany({
          where: { id: paymentId, status: { not: 'VERIFIED' } },
          data: {
            status: 'VERIFIED',
            receiptNumber: recNo,
            verifiedById: req.authUser!.id,
            verifiedAt: new Date(),
            remarks,
          },
        });
        if (claimed.count === 0) {
          throw new Error('Payment is already verified.');
        }

        const verifiedPayments = await tx.payment.findMany({
          where: { bookingId: payment.bookingId, status: 'VERIFIED' },
          select: { amountPaise: true },
        });
        const totalVerifiedPaise = verifiedPayments.reduce(
          (sum, p) => sum + p.amountPaise,
          0,
        );
        const outstandingBalancePaise = Math.max(
          0,
          payment.booking.totalPayablePaise - totalVerifiedPaise,
        );
        const isOutstandingDepositRemaining =
          payment.booking.admissionType === 'OLD_ADMISSION' &&
          payment.booking.depositVerificationStatus === 'REJECTED' &&
          outstandingBalancePaise > 0;

        if (isOutstandingDepositRemaining) {
          await tx.booking.update({
            where: { id: payment.bookingId },
            data: {
              bookingStatus: 'ADDITIONAL_INFO_REQUIRED',
              paymentStatus: 'PROOF_SUBMITTED',
              paidPaise: totalVerifiedPaise,
              adminRemarks:
                remarks ||
                `Verified partial payment. Outstanding refundable deposit of ₹${(outstandingBalancePaise / 100).toLocaleString('en-IN')} is still required before confirmation.`,
            },
          });
          await tx.auditLog.create({
            data: {
              actorUserId: req.authUser!.id,
              targetUserId: payment.userId,
              action: 'PAYMENT_VERIFIED_AWAITING_OUTSTANDING_DEPOSIT',
              resourceType: 'Payment',
              resourceId: paymentId,
              metadata: {
                bookingCode: payment.booking.bookingCode,
                receiptNumber: recNo,
                totalVerifiedPaise,
                outstandingBalancePaise,
              },
            },
          });
          return { recNo, confirmed: false, outstandingBalancePaise };
        }

        await tx.booking.update({
          where: { id: payment.bookingId },
          data: {
            bookingStatus: 'CONFIRMED',
            paymentStatus: 'VERIFIED',
            paidPaise: Math.max(
              payment.booking.totalPayablePaise,
              totalVerifiedPaise,
            ),
            ...(payment.booking.admissionType === 'OLD_ADMISSION' &&
            payment.booking.depositVerificationStatus === 'REJECTED'
              ? {
                  depositVerificationStatus: 'VERIFIED',
                  verifiedDepositPaise: payment.booking.depositPaise,
                  depositVerifiedAt: new Date(),
                  depositVerifiedById: req.authUser!.id,
                }
              : {}),
            confirmedAt: new Date(),
            adminRemarks: remarks,
          },
        });

        await ensureConfirmedSeatReservation(tx, payment.booking);

        const snap = payment.booking.pricingSnapshot as Record<
          string,
          unknown
        > | null;
        const isRenewal = Boolean(snap?.isRenewal);
        const renewedFromId =
          typeof snap?.renewedFromMembershipId === 'string'
            ? snap.renewedFromMembershipId
            : null;
        const carryForwardApplied =
          Number(snap?.carryForwardAppliedPaise ?? 0) > 0;

        const existingMembership = await tx.membership.findUnique({
          where: { bookingId: payment.bookingId },
        });
        if (!existingMembership) {
          await tx.membership.create({
            data: {
              userId: payment.userId,
              bookingId: payment.bookingId,
              hallId: payment.booking.hallId,
              seatId: payment.booking.seatId,
              timeSlotId: payment.booking.timeSlotId,
              planId: payment.booking.planId,
              startDate: payment.booking.startDate,
              endDate: payment.booking.endDate,
              depositPaise: payment.booking.depositPaise,
              depositCarriedForward: carryForwardApplied,
              renewedFromId: isRenewal ? renewedFromId : null,
              status: membershipStatus,
            },
          });
        }

        if (payment.booking.depositPaise > 0) {
          const existingDep = await tx.depositTransaction.findFirst({
            where: { bookingId: payment.bookingId },
          });
          if (!existingDep) {
            await tx.depositTransaction.create({
              data: {
                userId: payment.userId,
                bookingId: payment.bookingId,
                amountPaise: payment.booking.depositPaise,
                status: 'COLLECTED',
                processedById: req.authUser!.id,
              },
            });
          }
        }

        const existingTicket = await tx.bookingTicket.findUnique({
          where: { bookingId: payment.bookingId },
        });
        if (!existingTicket) {
          const ticketNumber = `SLT-${payment.booking.bookingCode.replace('SLB-', '')}`;
          await tx.bookingTicket.create({
            data: {
              ticketNumber,
              bookingId: payment.bookingId,
              qrPayload: crypto
                .createHash('sha256')
                .update(
                  `${ticketNumber}:${payment.booking.bookingCode}:${payment.userId}`,
                )
                .digest('hex')
                .slice(0, 24),
            },
          });
        }

        await tx.auditLog.create({
          data: {
            actorUserId: req.authUser!.id,
            targetUserId: payment.userId,
            action: 'PAYMENT_VERIFIED_BOOKING_CONFIRMED',
            resourceType: 'Payment',
            resourceId: paymentId,
            metadata: {
              bookingCode: payment.booking.bookingCode,
              receiptNumber: recNo,
            },
          },
        });

        return { recNo, confirmed: true, outstandingBalancePaise: 0 };
      });

      const snap = payment.booking.pricingSnapshot as Record<
        string,
        unknown
      > | null;
      const isRenewal = Boolean(snap?.isRenewal);
      const amountDisplay = `₹${(payment.amountPaise / 100).toLocaleString('en-IN')}`;

      if (!confirmed) {
        await createNotification({
          userId: payment.userId,
          title: 'Payment Verified — Outstanding Deposit Required',
          message: `Your payment of ${amountDisplay} (Receipt: ${receiptNumber}) for ${payment.booking.bookingCode} is verified. Please pay the remaining refundable deposit of ₹${(outstandingBalancePaise / 100).toLocaleString('en-IN')} to confirm your seat.`,
          type: 'ADDITIONAL_INFO_REQUIRED',
          linkUrl: '/student/bookings',
          bookingId: payment.bookingId,
          paymentId: payment.id,
          eventKey: `payment-verified-awaiting-deposit:${payment.id}`,
        });

        return res.json({
          success: true,
          receiptNumber,
          message:
            'Payment verified. Booking remains pending until the outstanding refundable deposit is paid and verified.',
        });
      }

      await createNotification({
        userId: payment.userId,
        title: isRenewal
          ? 'Renewal Payment Approved & Membership Renewed'
          : 'Payment Approved & Seat Confirmed',
        message: isRenewal
          ? `Your renewal payment of ${amountDisplay} (Receipt: ${receiptNumber}) is verified. Your membership for ${payment.booking.hall.name}, Seat ${payment.booking.seat.seatNumber} (${payment.booking.bookingCode}) is renewed for ${payment.booking.startDate.toISOString().slice(0, 10)} to ${payment.booking.endDate.toISOString().slice(0, 10)}.`
          : `Payment of ${amountDisplay} (Receipt: ${receiptNumber}) is verified. Your seat ${payment.booking.seat.seatNumber} in ${payment.booking.hall.name} (${payment.booking.bookingCode}) is confirmed for ${payment.booking.startDate.toISOString().slice(0, 10)} to ${payment.booking.endDate.toISOString().slice(0, 10)}.`,
        type: isRenewal ? 'MEMBERSHIP_ACTIVE' : 'PAYMENT_VERIFIED',
        linkUrl: isRenewal ? '/student/membership' : '/student/bookings',
        bookingId: payment.bookingId,
        paymentId: payment.id,
        eventKey: `payment-verified:${payment.id}`,
      });

      return res.json({
        success: true,
        receiptNumber,
        message: 'Payment verified and seat booking confirmed.',
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to verify payment.';
      return res.status(409).json({ success: false, message: msg });
    }
  },
);

adminOpsRouter.post(
  '/payments/:paymentId/reject',
  async (req: Request, res: Response) => {
    if (!(await hasAdminPermission(req, 'verifyPayments'))) {
      return res.status(403).json({
        success: false,
        message: 'Missing permission: verifyPayments.',
      });
    }
    const paymentId = String(req.params.paymentId);
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim()
        : 'Payment proof could not be verified.';

    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        booking: {
          include: {
            hall: { select: { name: true } },
            seat: { select: { seatNumber: true } },
          },
        },
      },
    });
    if (!payment) {
      return res
        .status(404)
        .json({ success: false, message: 'Payment not found.' });
    }

    if (payment.status === 'VERIFIED' || payment.status === 'REJECTED') {
      return res.status(409).json({
        success: false,
        message: `Payment is already ${payment.status.toLowerCase()}.`,
      });
    }

    const rejected = await prisma.$transaction(async (tx) => {
      const claimed = await tx.payment.updateMany({
        where: {
          id: paymentId,
          status: { notIn: ['VERIFIED', 'REJECTED'] },
        },
        data: {
          status: 'REJECTED',
          remarks: reason,
          verifiedById: req.authUser!.id,
          verifiedAt: new Date(),
        },
      });
      if (claimed.count === 0) {
        return false;
      }
      await tx.booking.update({
        where: { id: payment.bookingId },
        data: {
          bookingStatus: 'CANCELLED',
          paymentStatus: 'REJECTED',
          cancelledAt: new Date(),
          cancellationReason: reason,
        },
      });
      await tx.seatReservation.updateMany({
        where: { bookingId: payment.bookingId, status: 'ACTIVE' },
        data: { status: 'RELEASED', releasedAt: new Date() },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: req.authUser!.id,
          targetUserId: payment.userId,
          action: 'PAYMENT_REJECTED',
          resourceType: 'Payment',
          resourceId: paymentId,
          metadata: { reason },
        },
      });
      return true;
    });

    if (!rejected) {
      return res.status(409).json({
        success: false,
        message: 'This payment has already been processed by another administrator.',
      });
    }

    const snap = payment.booking.pricingSnapshot as Record<
      string,
      unknown
    > | null;
    const isRenewal = Boolean(snap?.isRenewal);
    await createNotification({
      userId: payment.userId,
      title: isRenewal
        ? 'Renewal Payment Rejected'
        : 'Payment Proof Rejected',
      message: `Your ${isRenewal ? 'renewal ' : ''}payment for ${payment.booking.hall.name}, Seat ${payment.booking.seat.seatNumber} (${payment.booking.bookingCode}) was rejected: ${reason}`,
      type: 'PAYMENT_REJECTED',
      linkUrl: isRenewal ? '/student/membership' : '/student/bookings',
      bookingId: payment.bookingId,
      paymentId: payment.id,
      eventKey: `payment-rejected:${payment.id}`,
    });

    return res.json({
      success: true,
      message: 'Payment rejected and seat hold released.',
    });
  },
);

adminOpsRouter.delete(
  '/payments/:paymentId',
  async (req: Request, res: Response) => {
    if (
      !(await hasAdminPermission(req, 'verifyPayments')) &&
      !(await hasAdminPermission(req, 'manageBookings'))
    ) {
      return res.status(403).json({
        success: false,
        message: 'Missing permission to delete payment records.',
      });
    }

    const paymentId = String(req.params.paymentId || '').trim();
    if (!paymentId) {
      return res.status(400).json({
        success: false,
        message: 'Invalid payment ID.',
      });
    }

    const reason =
      typeof req.body?.reason === 'string'
        ? req.body.reason.trim().slice(0, 500)
        : '';
    const confirmApproved = Boolean(req.body?.confirmApproved);

    try {
      const payment = await prisma.payment.findFirst({
        where: { id: paymentId, deletedAt: null },
        include: {
          user: { select: { id: true, fullName: true, studentRegId: true } },
          booking: {
            select: {
              id: true,
              bookingCode: true,
              bookingStatus: true,
              membership: { select: { id: true, status: true } },
            },
          },
        },
      });

      if (!payment) {
        return res.status(404).json({
          success: false,
          message: 'Payment record not found or already deleted.',
        });
      }

      if (payment.status === 'VERIFIED' && !confirmApproved) {
        return res.status(400).json({
          success: false,
          message:
            'Additional confirmation is required before voiding an approved payment record.',
        });
      }

      const now = new Date();
      const deleted = await prisma.$transaction(async (tx) => {
        const claimed = await tx.payment.updateMany({
          where: { id: paymentId, deletedAt: null },
          data: {
            deletedAt: now,
            deletedById: req.authUser!.id,
            deletionReason:
              reason ||
              (payment.status === 'VERIFIED'
                ? 'Approved payment voided by Admin'
                : 'Payment record deleted by Admin'),
          },
        });
        if (claimed.count === 0) {
          return false;
        }

        const remainingVerified = await tx.payment.findMany({
          where: {
            bookingId: payment.bookingId,
            status: 'VERIFIED',
            deletedAt: null,
          },
          select: { amountPaise: true },
        });
        const newPaidPaise = remainingVerified.reduce(
          (sum, row) => sum + row.amountPaise,
          0,
        );

        await tx.booking.update({
          where: { id: payment.bookingId },
          data: { paidPaise: newPaidPaise },
        });

        await tx.auditLog.create({
          data: {
            actorUserId: req.authUser!.id,
            targetUserId: payment.userId,
            action:
              payment.status === 'VERIFIED'
                ? 'ADMIN_VOID_APPROVED_PAYMENT'
                : 'ADMIN_DELETE_PAYMENT',
            resourceType: 'Payment',
            resourceId: payment.id,
            metadata: {
              bookingId: payment.bookingId,
              bookingCode: payment.booking.bookingCode,
              amountPaise: payment.amountPaise,
              method: payment.method,
              previousStatus: payment.status,
              deletionReason: reason || null,
              deletedAt: now.toISOString(),
              adminEmail: req.authUser!.email,
            },
            ipAddress: req.ip ?? null,
          },
        });

        return true;
      });

      if (!deleted) {
        return res.status(409).json({
          success: false,
          message: 'This payment record has already been deleted.',
        });
      }

      return res.json({
        success: true,
        message:
          payment.status === 'VERIFIED'
            ? 'Approved payment record voided and archived. Dashboard statistics updated.'
            : 'Payment record deleted successfully.',
      });
    } catch (err) {
      console.error('[AdminOps DeletePayment] Error:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to delete payment record. Please try again.',
      });
    }
  },
);

adminOpsRouter.post(
  '/payments/:paymentId/request-info',
  async (req: Request, res: Response) => {
    if (!(await hasAdminPermission(req, 'verifyPayments'))) {
      return res.status(403).json({
        success: false,
        message: 'Missing permission: verifyPayments.',
      });
    }
    const paymentId = String(req.params.paymentId);
    const remarks =
      typeof req.body?.remarks === 'string' && req.body.remarks.trim()
        ? req.body.remarks.trim()
        : 'Please upload a clearer payment screenshot and transaction reference.';

    const payment = await prisma.payment.update({
      where: { id: paymentId },
      data: {
        status: 'UNDER_VERIFICATION',
        remarks,
      },
      include: { booking: true },
    });

    await prisma.booking.update({
      where: { id: payment.bookingId },
      data: { bookingStatus: 'ADDITIONAL_INFO_REQUIRED', adminRemarks: remarks },
    });

    await createNotification({
      userId: payment.userId,
      title: 'Additional Payment Proof Requested',
      message: `Booking ${payment.booking.bookingCode}: ${remarks}`,
      type: 'PAYMENT_INFO_REQUESTED',
      linkUrl: '/student/bookings',
    });

    return res.json({ success: true, message: 'Student notified.' });
  },
);

adminOpsRouter.post(
  '/payments/:paymentId/partial',
  async (req: Request, res: Response) => {
    if (!(await hasAdminPermission(req, 'verifyPayments'))) {
      return res.status(403).json({
        success: false,
        message: 'Missing permission: verifyPayments.',
      });
    }
    const paymentId = String(req.params.paymentId);
    const receivedPaise = Number(req.body?.receivedPaise ?? 0);
    const remarks =
      typeof req.body?.remarks === 'string'
        ? req.body.remarks.trim()
        : 'Partial payment recorded';

    const payment = await prisma.payment.update({
      where: { id: paymentId },
      data: {
        status: 'PARTIALLY_PAID',
        amountPaise: Math.max(0, receivedPaise),
        remarks,
      },
    });
    await prisma.booking.update({
      where: { id: payment.bookingId },
      data: {
        paymentStatus: 'PARTIALLY_PAID',
        paidPaise: Math.max(0, receivedPaise),
      },
    });
    return res.json({ success: true, payment });
  },
);

/**
 * Refunds & Deposits
 */
adminOpsRouter.get('/refunds', async (_req: Request, res: Response) => {
  const refunds = await prisma.refund.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      user: { select: { fullName: true, studentRegId: true } },
      booking: { select: { bookingCode: true } },
    },
  });
  return res.json({ success: true, refunds });
});

adminOpsRouter.post(
  '/refunds/:id/process',
  async (req: Request, res: Response) => {
    if (!(await hasAdminPermission(req, 'processRefunds'))) {
      return res.status(403).json({
        success: false,
        message: 'Missing permission: processRefunds.',
      });
    }
    const id = String(req.params.id);
    const status =
      req.body?.status === 'REJECTED' ? 'REJECTED' : 'COMPLETED';
    const approvedAmountPaise =
      typeof req.body?.approvedAmountPaise === 'number'
        ? Math.max(0, req.body.approvedAmountPaise)
        : undefined;
    const transactionRef =
      typeof req.body?.transactionRef === 'string'
        ? req.body.transactionRef.trim()
        : null;

    const existing = await prisma.refund.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Refund not found.' });
    }

    const refund = await prisma.refund.update({
      where: { id },
      data: {
        status,
        approvedAmountPaise:
          approvedAmountPaise ?? existing.requestedAmountPaise,
        transactionRef,
        processedById: req.authUser!.id,
        processedAt: new Date(),
      },
    });

    await prisma.auditLog.create({
      data: {
        actorUserId: req.authUser!.id,
        targetUserId: refund.userId,
        action: `REFUND_${status}`,
        resourceType: 'Refund',
        resourceId: id,
      },
    });

    const amountDisplay = (
      (refund.approvedAmountPaise ?? refund.requestedAmountPaise) / 100
    ).toFixed(2);
    await createNotification({
      userId: refund.userId,
      title: `Refund ${status === 'COMPLETED' ? 'Processed' : 'Update'}`,
      message:
        status === 'COMPLETED'
          ? `Your refund of ₹${amountDisplay} has been processed.`
          : 'Your refund request could not be approved.',
      type: 'REFUND_UPDATE',
      linkUrl: '/student/payments',
    });

    return res.json({ success: true, refund });
  },
);

adminOpsRouter.get('/deposits', async (_req: Request, res: Response) => {
  const deposits = await prisma.depositTransaction.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      user: { select: { fullName: true, studentRegId: true } },
      booking: { select: { bookingCode: true } },
    },
  });
  return res.json({ success: true, deposits });
});

adminOpsRouter.post(
  '/deposits/:id/refund',
  async (req: Request, res: Response) => {
    if (!(await hasAdminPermission(req, 'processRefunds'))) {
      return res.status(403).json({
        success: false,
        message: 'Missing permission: processRefunds.',
      });
    }
    const id = String(req.params.id);
    const status =
      req.body?.status === 'FORFEITED'
        ? 'FORFEITED'
        : req.body?.status === 'CARRIED_FORWARD'
          ? 'CARRIED_FORWARD'
          : 'REFUNDED';
    const remarks =
      typeof req.body?.remarks === 'string' ? req.body.remarks.trim() : null;

    const deposit = await prisma.depositTransaction.update({
      where: { id },
      data: {
        status,
        remarks,
        refundDate: new Date(),
        processedById: req.authUser!.id,
      },
    });
    return res.json({ success: true, deposit });
  },
);

/**
 * Financial & Occupancy Reports
 */
adminOpsRouter.get('/reports', async (req: Request, res: Response) => {
  try {
    const range = typeof req.query.range === 'string' ? req.query.range : 'month';
    const todayIso = getKolkataTodayIso();
    const mappedPreset =
      range === 'today'
        ? 'today'
        : range === 'week'
          ? 'this_week'
          : range === 'year'
            ? 'this_year'
            : range === 'all'
              ? 'all'
              : 'this_month';
    const startFilter =
      mappedPreset === 'all'
        ? undefined
        : resolveKolkataDateRange(mappedPreset, todayIso).startUtc;

    const [verifiedPayments, bookings, deposits, refunds, halls] =
      await Promise.all([
        prisma.payment.findMany({
          where: {
            deletedAt: null,
            status: 'VERIFIED',
            ...(startFilter ? { createdAt: { gte: startFilter } } : {}),
          },
          include: {
            booking: {
              select: {
                hallId: true,
                baseFeePaise: true,
                depositPaise: true,
                discountPaise: true,
              },
            },
          },
        }),
        prisma.booking.findMany({
          where: startFilter ? { createdAt: { gte: startFilter } } : undefined,
          select: { id: true, bookingStatus: true, hallId: true },
        }),
        prisma.depositTransaction.findMany({
          where: startFilter ? { createdAt: { gte: startFilter } } : undefined,
        }),
        prisma.refund.findMany({
          where: {
            status: 'COMPLETED',
            ...(startFilter ? { processedAt: { gte: startFilter } } : {}),
          },
        }),
        prisma.hall.findMany({
          orderBy: { displayOrder: 'asc' },
          select: { id: true, name: true, code: true, totalCapacity: true },
        }),
      ]);

    const totalRevenueCollectedPaise = verifiedPayments.reduce(
      (sum, p) => sum + p.amountPaise,
      0,
    );
    const membershipRevenuePaise = verifiedPayments.reduce(
      (sum, p) =>
        sum + Math.max(0, p.booking.baseFeePaise - p.booking.discountPaise),
      0,
    );
    const heldDepositsPaise = deposits
      .filter((d) => d.status === 'COLLECTED')
      .reduce((sum, d) => sum + d.amountPaise, 0);
    const refundedDepositsPaise = deposits
      .filter((d) => d.status === 'REFUNDED')
      .reduce((sum, d) => sum + d.amountPaise, 0);
    const processedRefundsPaise = refunds.reduce(
      (sum, r) => sum + (r.approvedAmountPaise ?? r.requestedAmountPaise),
      0,
    );

    const hallBreakdown = halls.map((h) => {
      const hallPayments = verifiedPayments.filter(
        (p) => p.booking.hallId === h.id,
      );
      const hallBookings = bookings.filter((b) => b.hallId === h.id);
      return {
        hallId: h.id,
        hallName: h.name,
        hallCode: h.code,
        totalCapacity: h.totalCapacity,
        bookingsCount: hallBookings.length,
        confirmedCount: hallBookings.filter(
          (b) => b.bookingStatus === 'CONFIRMED',
        ).length,
        revenuePaise: hallPayments.reduce((s, p) => s + p.amountPaise, 0),
      };
    });

    return res.json({
      success: true,
      report: {
        range,
        totalRevenueCollectedPaise,
        membershipRevenuePaise,
        heldDepositsPaise,
        refundedDepositsPaise,
        processedRefundsPaise,
        totalBookings: bookings.length,
        confirmedBookings: bookings.filter(
          (b) => b.bookingStatus === 'CONFIRMED',
        ).length,
        cancelledBookings: bookings.filter(
          (b) => b.bookingStatus === 'CANCELLED',
        ).length,
        hallBreakdown,
      },
    });
  } catch (err) {
    console.error('[AdminOps Reports] Error:', err);
    return res
      .status(500)
      .json({ success: false, message: 'Failed to generate reports.' });
  }
});

/**
 * GET /api/admin/ops/reports/export?format=csv|xlsx|pdf&type=bookings|payments|memberships
 */
adminOpsRouter.get('/reports/export', async (req: Request, res: Response) => {
  try {
    if (!(await hasAdminPermission(req, 'viewReports'))) {
      return res.status(403).json({
        success: false,
        message: 'Missing permission: viewReports.',
      });
    }
    const format = typeof req.query.format === 'string' ? req.query.format : 'csv';
    const type = typeof req.query.type === 'string' ? req.query.type : 'bookings';

    let headers: string[] = [];
    let rows: (string | number)[][] = [];

    if (type === 'payments') {
      headers = [
        'Receipt No',
        'Booking Code',
        'Student',
        'Reg ID',
        'Method',
        'Amount (INR)',
        'Status',
        'UTR / Ref',
        'Date',
      ];
      const items = await prisma.payment.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { fullName: true, studentRegId: true } },
          booking: { select: { bookingCode: true } },
        },
      });
      rows = items.map((p) => [
        p.receiptNumber || '-',
        p.booking.bookingCode,
        p.user.fullName,
        p.user.studentRegId || '-',
        p.method,
        (p.amountPaise / 100).toFixed(2),
        p.status,
        p.transactionRef || '-',
        p.createdAt.toISOString().slice(0, 10),
      ]);
    } else if (type === 'memberships') {
      headers = [
        'Student',
        'Reg ID',
        'Hall',
        'Seat',
        'Slot',
        'Plan',
        'Start Date',
        'End Date',
        'Status',
      ];
      const items = await prisma.membership.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { fullName: true, studentRegId: true } },
          hall: { select: { name: true } },
          seat: { select: { seatNumber: true } },
          timeSlot: { select: { name: true } },
          plan: { select: { name: true } },
        },
      });
      rows = items.map((m) => [
        m.user.fullName,
        m.user.studentRegId || '-',
        m.hall.name,
        m.seat.seatNumber,
        m.timeSlot.name,
        m.plan.name,
        m.startDate.toISOString().slice(0, 10),
        m.endDate.toISOString().slice(0, 10),
        m.status,
      ]);
    } else {
      headers = [
        'Booking Code',
        'Student',
        'Reg ID',
        'Hall',
        'Seat',
        'Plan',
        'Start',
        'End',
        'Total (INR)',
        'Status',
      ];
      const items = await prisma.booking.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          student: { select: { fullName: true, studentRegId: true } },
          hall: { select: { name: true } },
          seat: { select: { seatNumber: true } },
          plan: { select: { name: true } },
        },
      });
      rows = items.map((b) => [
        b.bookingCode,
        b.student.fullName,
        b.student.studentRegId || '-',
        b.hall.name,
        b.seat.seatNumber,
        b.plan.name,
        b.startDate.toISOString().slice(0, 10),
        b.endDate.toISOString().slice(0, 10),
        (b.totalPayablePaise / 100).toFixed(2),
        b.bookingStatus,
      ]);
    }

    if (format === 'xlsx') {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet(`Sankalp_${type}`);
      sheet.addRow(headers);
      sheet.getRow(1).font = { bold: true };
      for (const r of rows) sheet.addRow(r);
      const buffer = await workbook.xlsx.writeBuffer();
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="Sankalp_${type}_report.xlsx"`,
      );
      return res.send(Buffer.from(buffer));
    }

    if (format === 'pdf') {
      const pdfBuffer = await new Promise<Buffer>((resolve, reject) => {
        const doc = new PDFDocument({
          size: 'A4',
          layout: 'landscape',
          margin: 32,
        });
        const chunks: Buffer[] = [];
        doc.on('data', (c: Buffer) => chunks.push(c));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);

        doc
          .fontSize(15)
          .fillColor('#29384C')
          .text(`Sankalp Library — ${type.toUpperCase()} Report`);
        doc
          .fontSize(9)
          .fillColor('#64748B')
          .text(`Generated on ${new Date().toISOString().slice(0, 10)}`);
        doc.moveDown(1);

        doc.fontSize(8.5).fillColor('#29384C').text(headers.join('  |  '));
        doc.moveDown(0.4);
        for (const r of rows.slice(0, 100)) {
          doc.fontSize(8).fillColor('#475569').text(r.join('  |  '));
        }
        doc.end();
      });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="Sankalp_${type}_report.pdf"`,
      );
      return res.send(pdfBuffer);
    }

    const csvEscape = (v: string | number) =>
      `"${String(v).replace(/"/g, '""')}"`;
    const csvContent = [
      headers.map(csvEscape).join(','),
      ...rows.map((r) => r.map(csvEscape).join(',')),
    ].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="Sankalp_${type}_report.csv"`,
    );
    return res.send(csvContent);
  } catch (err) {
    console.error('[AdminOps Export] Error:', err);
    return res
      .status(500)
      .json({ success: false, message: 'Failed to export report.' });
  }
});

/**
 * Primary Admin Permission Delegation
 */
adminOpsRouter.get(
  '/permissions',
  requirePrimaryAdmin,
  async (_req: Request, res: Response) => {
    const admins = await prisma.user.findMany({
      where: { role: 'ADMIN', isPrimaryAdmin: false },
      select: {
        id: true,
        fullName: true,
        email: true,
        isActive: true,
        adminPermission: true,
      },
    });
    return res.json({ success: true, admins });
  },
);

adminOpsRouter.put(
  '/permissions/:adminId',
  requirePrimaryAdmin,
  async (req: Request, res: Response) => {
    const adminId = String(req.params.adminId);
    const body = req.body as Partial<Record<PermissionKey, boolean>>;
    const permission = await prisma.adminPermission.upsert({
      where: { userId: adminId },
      update: {
        ...(body.manageHalls !== undefined
          ? { manageHalls: body.manageHalls }
          : {}),
        ...(body.manageSeats !== undefined
          ? { manageSeats: body.manageSeats }
          : {}),
        ...(body.manageBookings !== undefined
          ? { manageBookings: body.manageBookings }
          : {}),
        ...(body.managePlans !== undefined
          ? { managePlans: body.managePlans }
          : {}),
        ...(body.verifyPayments !== undefined
          ? { verifyPayments: body.verifyPayments }
          : {}),
        ...(body.configureQr !== undefined
          ? { configureQr: body.configureQr }
          : {}),
        ...(body.applyDiscounts !== undefined
          ? { applyDiscounts: body.applyDiscounts }
          : {}),
        ...(body.processRefunds !== undefined
          ? { processRefunds: body.processRefunds }
          : {}),
        ...(body.viewReports !== undefined
          ? { viewReports: body.viewReports }
          : {}),
        ...(body.accessDocuments !== undefined
          ? { accessDocuments: body.accessDocuments }
          : {}),
      },
      create: {
        userId: adminId,
        manageHalls: body.manageHalls ?? true,
        manageSeats: body.manageSeats ?? true,
        manageBookings: body.manageBookings ?? true,
        managePlans: body.managePlans ?? true,
        verifyPayments: body.verifyPayments ?? true,
        configureQr: body.configureQr ?? true,
        applyDiscounts: body.applyDiscounts ?? true,
        processRefunds: body.processRefunds ?? true,
        viewReports: body.viewReports ?? true,
        accessDocuments: body.accessDocuments ?? true,
      },
    });
    return res.json({ success: true, permission });
  },
);

/**
 * Seat Booking Cancellation Requests
 */
adminOpsRouter.get(
  '/cancellation-requests/count',
  async (_req: Request, res: Response) => {
    try {
      const pendingCount = await prisma.cancellationRequest.count({
        where: { status: 'PENDING' },
      });
      return res.json({ success: true, pendingCount });
    } catch (err) {
      console.error('[Cancellation Count] Error:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to load pending cancellation count.',
      });
    }
  },
);

adminOpsRouter.get(
  '/cancellation-requests',
  async (req: Request, res: Response) => {
    try {
      const tab = typeof req.query.tab === 'string' ? req.query.tab : 'pending';
      const search =
        typeof req.query.search === 'string' ? req.query.search.trim() : '';

      const where: Record<string, unknown> = {};
      if (tab === 'pending') where.status = 'PENDING';
      else if (tab === 'approved') where.status = 'APPROVED';
      else if (tab === 'rejected') where.status = 'REJECTED';

      if (search) {
        where.OR = [
          { requestCode: { contains: search } },
          { reason: { contains: search } },
          { student: { fullName: { contains: search } } },
          {
            student: {
              studentRegId: { contains: search },
            },
          },
          { booking: { bookingCode: { contains: search } } },
          { seat: { seatNumber: { contains: search } } },
        ];
      }

      const [
        allCount,
        pendingCount,
        approvedCount,
        rejectedCount,
        requestsRaw,
      ] = await Promise.all([
        prisma.cancellationRequest.count(),
        prisma.cancellationRequest.count({ where: { status: 'PENDING' } }),
        prisma.cancellationRequest.count({ where: { status: 'APPROVED' } }),
        prisma.cancellationRequest.count({ where: { status: 'REJECTED' } }),
        prisma.cancellationRequest.findMany({
          where,
          orderBy: { requestedAt: 'desc' },
          take: 150,
          include: {
            student: {
              select: {
                id: true,
                fullName: true,
                studentRegId: true,
                email: true,
                documents: {
                  where: { kind: 'PHOTO' },
                  select: { storageKey: true, mimeType: true },
                  take: 1,
                },
              },
            },
            hall: {
              select: { id: true, code: true, name: true, displayOrder: true },
            },
            seat: { select: { id: true, seatNumber: true, rowIndex: true } },
            membership: {
              select: {
                id: true,
                status: true,
                startDate: true,
                endDate: true,
                depositPaise: true,
              },
            },
            booking: {
              select: {
                id: true,
                bookingCode: true,
                bookingStatus: true,
                paymentStatus: true,
                baseFeePaise: true,
                depositPaise: true,
                totalPayablePaise: true,
                paidPaise: true,
                startDate: true,
                endDate: true,
                plan: { select: { id: true, name: true } },
                depositTxns: {
                  select: { id: true, amountPaise: true, status: true },
                },
                refunds: {
                  select: {
                    id: true,
                    requestedAmountPaise: true,
                    approvedAmountPaise: true,
                    status: true,
                  },
                },
              },
            },
            reviewedBy: {
              select: { id: true, fullName: true, email: true },
            },
          },
        }),
      ]);

      const requests = await Promise.all(
        requestsRaw.map(async (r) => {
          const photo = r.student.documents[0];
          const photoUrl = photo
            ? await getSignedObjectUrl(photo.storageKey, photo.mimeType, 300)
            : null;
          return {
            ...r,
            student: {
              id: r.student.id,
              fullName: r.student.fullName,
              studentRegId: r.student.studentRegId,
              email: r.student.email,
              photoUrl,
            },
          };
        }),
      );

      return res.json({
        success: true,
        summary: {
          allCount,
          pendingCount,
          approvedCount,
          rejectedCount,
        },
        requests,
      });
    } catch (err) {
      console.error('[List Cancellation Requests] Error:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to load cancellation requests.',
      });
    }
  },
);

adminOpsRouter.post(
  '/cancellation-requests/:id/approve',
  async (req: Request, res: Response) => {
    if (!(await hasAdminPermission(req, 'manageBookings'))) {
      return res.status(403).json({
        success: false,
        message: 'Missing permission: manageBookings.',
      });
    }

    const requestId = String(req.params.id);
    const remarks =
      typeof req.body?.remarks === 'string'
        ? req.body.remarks.trim().slice(0, 500)
        : '';
    const now = new Date();

    try {
      const result = await prisma.$transaction(async (tx) => {
        const existing = await tx.cancellationRequest.findUnique({
          where: { id: requestId },
          include: {
            hall: { select: { code: true, name: true } },
            seat: { select: { seatNumber: true } },
            booking: {
              select: {
                id: true,
                bookingCode: true,
                bookingStatus: true,
                paidPaise: true,
                depositPaise: true,
              },
            },
          },
        });

        if (!existing) {
          throw new Error('NOT_FOUND');
        }
        if (existing.status !== 'PENDING') {
          throw new Error('ALREADY_PROCESSED');
        }

        const updatedReq = await tx.cancellationRequest.updateMany({
          where: { id: requestId, status: 'PENDING' },
          data: {
            status: 'APPROVED',
            reviewedById: req.authUser!.id,
            reviewedAt: now,
            adminRemarks: remarks || null,
          },
        });
        if (updatedReq.count === 0) {
          throw new Error('ALREADY_PROCESSED');
        }

        await tx.booking.update({
          where: { id: existing.bookingId },
          data: {
            bookingStatus: 'CANCELLED',
            cancelledAt: now,
            cancellationReason: existing.reason,
            adminRemarks: remarks || null,
          },
        });

        await tx.seatReservation.updateMany({
          where: { bookingId: existing.bookingId, status: 'ACTIVE' },
          data: {
            status: 'RELEASED',
            releasedAt: now,
            remarks: `Cancellation approved (${existing.requestCode})`,
          },
        });

        await tx.membership.updateMany({
          where: {
            bookingId: existing.bookingId,
            status: { in: ['ACTIVE', 'EXPIRING_SOON', 'UPCOMING'] },
          },
          data: { status: 'CANCELLED' },
        });

        // Preserve any COLLECTED refundable deposit as held until Admin explicitly
        // processes a refund, so the student is not charged again if they book a new seat.

        await tx.auditLog.create({
          data: {
            actorUserId: req.authUser!.id,
            targetUserId: existing.studentId,
            action: 'APPROVE_CANCELLATION_REQUEST',
            resourceType: 'CancellationRequest',
            resourceId: existing.id,
            metadata: {
              requestCode: existing.requestCode,
              bookingCode: existing.booking.bookingCode,
              hallCode: existing.hall.code,
              seatNumber: existing.seat.seatNumber,
              remarks: remarks || null,
            },
            ipAddress: req.ip ?? null,
          },
        });

        return existing;
      });

      await createNotification({
        userId: result.studentId,
        recipientRole: 'STUDENT',
        title: 'Cancellation Request Approved',
        message: `Your cancellation request (${result.requestCode}) for ${result.hall.name}, Cabin ${result.seat.seatNumber} (${result.booking.bookingCode}) has been approved.${remarks ? ` Admin note: ${remarks}` : ''}`,
        type: 'CANCELLATION_APPROVED',
        linkUrl: '/student/bookings',
        bookingId: result.bookingId,
        relatedRecordId: result.id,
        eventKey: `cancel-approved:${result.id}`,
      });

      await createNotification({
        userId: result.studentId,
        recipientRole: 'STUDENT',
        title: 'Allocated Cabin Released',
        message: `Cabin ${result.seat.seatNumber} in ${result.hall.name} has been released following cancellation approval of ${result.booking.bookingCode}.`,
        type: 'CABIN_RELEASED',
        linkUrl: '/student/dashboard',
        bookingId: result.bookingId,
        relatedRecordId: result.id,
        eventKey: `cabin-released:${result.id}`,
      });

      return res.json({
        success: true,
        message: `Cancellation approved. Cabin ${result.seat.seatNumber} in ${result.hall.name} is now available.`,
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        return res.status(404).json({
          success: false,
          message: 'Cancellation request not found.',
        });
      }
      if (err instanceof Error && err.message === 'ALREADY_PROCESSED') {
        return res.status(409).json({
          success: false,
          message: 'This cancellation request has already been processed.',
        });
      }
      console.error('[Approve Cancellation] Error:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to approve cancellation request.',
      });
    }
  },
);

adminOpsRouter.post(
  '/cancellation-requests/:id/reject',
  async (req: Request, res: Response) => {
    if (!(await hasAdminPermission(req, 'manageBookings'))) {
      return res.status(403).json({
        success: false,
        message: 'Missing permission: manageBookings.',
      });
    }

    const requestId = String(req.params.id);
    const reason =
      typeof req.body?.reason === 'string'
        ? req.body.reason.trim().slice(0, 500)
        : '';
    if (reason.length < 3) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a rejection reason (at least 3 characters).',
      });
    }

    const now = new Date();

    try {
      const existing = await prisma.cancellationRequest.findUnique({
        where: { id: requestId },
        include: {
          hall: { select: { code: true, name: true } },
          seat: { select: { seatNumber: true } },
          booking: { select: { bookingCode: true } },
        },
      });

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: 'Cancellation request not found.',
        });
      }
      if (existing.status !== 'PENDING') {
        return res.status(409).json({
          success: false,
          message: 'This cancellation request has already been processed.',
        });
      }

      const updated = await prisma.$transaction(async (tx) => {
        const resUpdate = await tx.cancellationRequest.updateMany({
          where: { id: requestId, status: 'PENDING' },
          data: {
            status: 'REJECTED',
            reviewedById: req.authUser!.id,
            reviewedAt: now,
            adminRemarks: reason,
          },
        });
        if (resUpdate.count === 0) return false;

        await tx.auditLog.create({
          data: {
            actorUserId: req.authUser!.id,
            targetUserId: existing.studentId,
            action: 'REJECT_CANCELLATION_REQUEST',
            resourceType: 'CancellationRequest',
            resourceId: existing.id,
            metadata: {
              requestCode: existing.requestCode,
              bookingCode: existing.booking.bookingCode,
              reason,
            },
            ipAddress: req.ip ?? null,
          },
        });
        return true;
      });

      if (!updated) {
        return res.status(409).json({
          success: false,
          message: 'This cancellation request has already been processed.',
        });
      }

      await createNotification({
        userId: existing.studentId,
        recipientRole: 'STUDENT',
        title: 'Cancellation Request Rejected',
        message: `Your cancellation request (${existing.requestCode}) for ${existing.hall.name}, Cabin ${existing.seat.seatNumber} (${existing.booking.bookingCode}) was rejected. Reason: ${reason}`,
        type: 'CANCELLATION_REJECTED',
        linkUrl: '/student/bookings',
        bookingId: existing.bookingId,
        relatedRecordId: existing.id,
        eventKey: `cancel-rejected:${existing.id}`,
      });

      return res.json({
        success: true,
        message:
          'Cancellation request rejected. The student booking and cabin allocation remain active.',
      });
    } catch (err) {
      console.error('[Reject Cancellation] Error:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to reject cancellation request.',
      });
    }
  },
);
