import ExcelJS from 'exceljs';
import { prisma } from '../db/prisma';
import {
  getKolkataDayBounds,
  getKolkataTodayIso,
  resolveKolkataDateRange,
} from '../utils/bookingDates';
import { PDFDocument } from '../utils/pdfkit';
import { getSignedObjectUrl } from './storageService';

export type DetailCategory =
  | 'students'
  | 'cabins'
  | 'bookings'
  | 'payments'
  | 'deposits'
  | 'refunds'
  | 'memberships';

export interface DashboardDetailQuery {
  metric: string;
  search?: string;
  hallId?: string;
  timeSlotId?: string;
  datePreset?: string;
  from?: string;
  to?: string;
  month?: string;
  planName?: string;
  gender?: string;
  method?: string;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface DashboardDetailResult {
  metric: string;
  title: string;
  subtitle: string;
  category: DetailCategory;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  summary: Array<{ label: string; value: string | number }>;
  rows: Array<Record<string, unknown>>;
}

function toIstMonthKey(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })
    .format(d)
    .slice(0, 7);
}

function formatInr(paise: number): string {
  const hasSub = Math.abs(paise) % 100 !== 0;
  return `₹${(paise / 100).toLocaleString('en-IN', {
    minimumFractionDigits: hasSub ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

function normalizeSearch(s?: string): string {
  return (s ?? '').trim().toLowerCase();
}

function matchesSearch(
  q: string,
  ...fields: Array<string | number | null | undefined>
): boolean {
  if (!q) return true;
  return fields.some((f) => String(f ?? '').toLowerCase().includes(q));
}

function paginateAndSort<T extends Record<string, unknown>>(
  items: T[],
  query: DashboardDetailQuery,
): { rows: T[]; total: number; page: number; limit: number; totalPages: number } {
  const sortBy = query.sortBy?.trim();
  const sortDir = query.sortDir === 'asc' ? 1 : -1;

  const sorted = sortBy
    ? [...items].sort((a, b) => {
        const av = a[sortBy];
        const bv = b[sortBy];
        if (av === bv) return 0;
        if (av === null || av === undefined) return 1;
        if (bv === null || bv === undefined) return -1;
        if (typeof av === 'number' && typeof bv === 'number') {
          return (av - bv) * sortDir;
        }
        return String(av).localeCompare(String(bv)) * sortDir;
      })
    : items;

  const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(totalPages, Math.max(1, Number(query.page) || 1));
  const start = (page - 1) * limit;

  return {
    rows: sorted.slice(start, start + limit),
    total,
    page,
    limit,
    totalPages,
  };
}

const METRIC_META: Record<
  string,
  { title: string; subtitle: string; category: DetailCategory }
> = {
  'registered-students': {
    title: 'Registered Students',
    subtitle: 'All active student accounts registered in Sankalp Abhyasika',
    category: 'students',
  },
  'active-students': {
    title: 'Active Students',
    subtitle: 'Enabled student accounts eligible for bookings and portal access',
    category: 'students',
  },
  'inactive-students': {
    title: 'Inactive Students',
    subtitle: 'Deactivated student accounts',
    category: 'students',
  },
  'male-students': {
    title: 'Male Students',
    subtitle: 'Registered students with gender Male',
    category: 'students',
  },
  'female-students': {
    title: 'Female Students',
    subtitle: 'Registered students with gender Female',
    category: 'students',
  },
  'other-gender-students': {
    title: 'Other / Not Specified Students',
    subtitle: 'Registered students with Other or Not Specified gender',
    category: 'students',
  },
  'students-with-cabins': {
    title: 'Students With Allocated Cabins',
    subtitle: 'Students holding an active confirmed cabin allocation today',
    category: 'students',
  },
  'students-without-cabins': {
    title: 'Students Without Cabins',
    subtitle: 'Registered students without an active cabin allocation today',
    category: 'students',
  },
  'monthly-registrations': {
    title: 'Monthly Student Registrations',
    subtitle: 'Students registered in the selected calendar month (IST)',
    category: 'students',
  },
  'total-cabins': {
    title: 'Total Cabins',
    subtitle: 'All configured physical study cabins across halls',
    category: 'cabins',
  },
  'allocated-cabins': {
    title: 'Allocated Cabins',
    subtitle: 'Cabins with an active confirmed booking today',
    category: 'cabins',
  },
  'available-cabins': {
    title: 'Available Cabins',
    subtitle: 'Cabins currently open and available for booking today',
    category: 'cabins',
  },
  'temp-reserved-cabins': {
    title: 'Temporarily Reserved Cabins',
    subtitle: 'Cabins held during checkout or pending payment verification',
    category: 'cabins',
  },
  'blocked-cabins': {
    title: 'Blocked / Maintenance Cabins',
    subtitle: 'Cabins marked under maintenance or in a maintenance hall',
    category: 'cabins',
  },
  'upcoming-confirmed-cabins': {
    title: 'Upcoming Confirmed Cabins',
    subtitle: 'Confirmed future cabin reservations starting after today',
    category: 'cabins',
  },
  'upcoming-seats': {
    title: 'Upcoming Seats',
    subtitle: 'Confirmed future seat allocations whose membership starts after today (IST)',
    category: 'cabins',
  },
  'pending-bookings': {
    title: 'Pending Booking Requests',
    subtitle: 'Bookings awaiting payment submission, verification, or info',
    category: 'bookings',
  },
  'monthly-bookings': {
    title: 'Monthly Booking Trends',
    subtitle: 'Non-cancelled/non-expired bookings created in the selected month',
    category: 'bookings',
  },
  'pending-approvals': {
    title: 'Pending Payment Approvals',
    subtitle: 'Submitted payments awaiting administrator verification',
    category: 'payments',
  },
  'pending-cash-approvals': {
    title: 'Pending Cash Payment Approvals',
    subtitle: 'Cash payment proofs awaiting administrator verification',
    category: 'payments',
  },
  'pending-upi-approvals': {
    title: 'Pending UPI Payment Approvals',
    subtitle: 'UPI payment proofs awaiting administrator verification',
    category: 'payments',
  },
  'total-revenue': {
    title: 'Total Revenue (All-Time)',
    subtitle: 'All verified payment transactions recorded in D1',
    category: 'payments',
  },
  'current-month-revenue': {
    title: 'Current Month Revenue',
    subtitle: 'Verified payment transactions in the current IST calendar month',
    category: 'payments',
  },
  'today-revenue': {
    title: "Today's Revenue",
    subtitle: 'Verified payment transactions for today (IST)',
    category: 'payments',
  },
  'cash-payments': {
    title: 'Cash Payments',
    subtitle: 'Verified cash transactions within the selected date range',
    category: 'payments',
  },
  'upi-payments': {
    title: 'UPI Payments',
    subtitle: 'Verified UPI transactions within the selected date range',
    category: 'payments',
  },
  'approved-payments': {
    title: 'Approved Payments',
    subtitle: 'All verified payments within the selected date range',
    category: 'payments',
  },
  'pending-payment-amount': {
    title: 'Pending Payment Records',
    subtitle: 'Submitted payments currently pending verification',
    category: 'payments',
  },
  'renewal-revenue': {
    title: 'Renewal Revenue',
    subtitle: 'Verified membership renewal payments within the selected date range',
    category: 'payments',
  },
  'monthly-revenue': {
    title: 'Monthly Revenue Transactions',
    subtitle: 'Verified payments recorded in the selected IST month',
    category: 'payments',
  },
  'security-deposits-held': {
    title: 'Security Deposits Held',
    subtitle: 'Refundable deposits currently held in the selected date range',
    category: 'deposits',
  },
  'refunded-amount': {
    title: 'Refunded Amount',
    subtitle: 'Completed refunds and refunded deposits in the selected date range',
    category: 'refunds',
  },
  'active-memberships': {
    title: 'Active Memberships',
    subtitle: 'Currently active and expiring-soon memberships',
    category: 'memberships',
  },
  'monthly-plans': {
    title: 'Monthly Plans (1M)',
    subtitle: 'Active 1-month memberships',
    category: 'memberships',
  },
  'three-month-plans': {
    title: 'Three-Month Plans (3M)',
    subtitle: 'Active 3-month memberships',
    category: 'memberships',
  },
  'six-month-plans': {
    title: 'Six-Month Plans (6M)',
    subtitle: 'Active 6-month memberships',
    category: 'memberships',
  },
  'custom-memberships': {
    title: 'Custom Memberships',
    subtitle: 'Active memberships on custom/annual durations',
    category: 'memberships',
  },
  'expiring-today': {
    title: 'Memberships Expiring Today',
    subtitle: 'Active memberships ending today (IST)',
    category: 'memberships',
  },
  'expiring-3-days': {
    title: 'Memberships Expiring Within 3 Days',
    subtitle: 'Active memberships ending within the next 3 days',
    category: 'memberships',
  },
  'expiring-7-days': {
    title: 'Memberships Expiring Within 7 Days',
    subtitle: 'Active memberships ending within the next 7 days',
    category: 'memberships',
  },
  'expired-memberships': {
    title: 'Expired Memberships',
    subtitle: 'Past memberships with EXPIRED status',
    category: 'memberships',
  },
  'pending-renewals': {
    title: 'Pending Renewals',
    subtitle: 'Pending renewal booking requests awaiting completion/approval',
    category: 'bookings',
  },
  'completed-renewals': {
    title: 'Completed Renewals',
    subtitle: 'Confirmed membership renewal bookings',
    category: 'bookings',
  },
  'plan-distribution': {
    title: 'Active Memberships by Plan',
    subtitle: 'Active memberships filtered by selected plan',
    category: 'memberships',
  },
};

export async function getAdminDashboardDetail(
  query: DashboardDetailQuery,
): Promise<DashboardDetailResult> {
  const meta = METRIC_META[query.metric];
  if (!meta) {
    throw new Error(`Unknown dashboard metric: ${query.metric}`);
  }

  const todayIso = getKolkataTodayIso();
  const { dayDate, weekAhead } = getKolkataDayBounds(todayIso);
  const threeDaysAhead = new Date(dayDate.getTime() + 3 * 24 * 60 * 60 * 1000);
  const monthStartIso = `${todayIso.slice(0, 7)}-01`;
  const monthStartUtc = new Date(`${monthStartIso}T00:00:00+05:30`);
  const todayStartUtc = new Date(`${todayIso}T00:00:00+05:30`);
  const todayEndUtc = new Date(`${todayIso}T23:59:59.999+05:30`);
  const appliedRange = resolveKolkataDateRange(
    query.datePreset || 'this_month',
    todayIso,
    query.from,
    query.to,
  );
  const now = new Date();
  const q = normalizeSearch(query.search);

  // 1. STUDENTS CATEGORY
  if (meta.category === 'students') {
    const [students, activeConfirmedResvs] = await Promise.all([
      prisma.user.findMany({
        where: { role: 'STUDENT', deletedAt: null },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          studentRegId: true,
          fullName: true,
          email: true,
          isActive: true,
          createdAt: true,
          studentProfile: {
            select: {
              gender: true,
              mobileNumber: true,
              completionPercentage: true,
              isComplete: true,
            },
          },
          documents: {
            where: { kind: 'PHOTO' },
            select: { storageKey: true, mimeType: true },
            take: 1,
          },
          memberships: {
            where: { status: { in: ['ACTIVE', 'EXPIRING_SOON', 'UPCOMING'] } },
            orderBy: { endDate: 'desc' },
            take: 1,
            select: { status: true },
          },
        },
      }),
      prisma.seatReservation.findMany({
        where: {
          status: 'ACTIVE',
          kind: 'CONFIRMED',
          startDate: { lte: dayDate },
          endDate: { gte: dayDate },
          ...(query.hallId ? { hallId: query.hallId } : {}),
          ...(query.timeSlotId ? { timeSlotId: query.timeSlotId } : {}),
          booking: {
            bookingStatus: 'CONFIRMED',
            student: { deletedAt: null },
          },
        },
        select: {
          hall: { select: { name: true, code: true } },
          seat: { select: { seatNumber: true } },
          booking: { select: { studentId: true } },
        },
      }),
    ]);

    const allocMap = new Map<string, { hallName: string; seatNumber: string }>();
    for (const r of activeConfirmedResvs) {
      if (r.booking?.studentId && !allocMap.has(r.booking.studentId)) {
        allocMap.set(r.booking.studentId, {
          hallName: r.hall.name,
          seatNumber: r.seat.seatNumber,
        });
      }
    }

    const filtered = students.filter((st) => {
      const g = (st.studentProfile?.gender ?? '').trim().toUpperCase();
      const hasCabin = allocMap.has(st.id);

      if (query.metric === 'active-students' && !st.isActive) return false;
      if (query.metric === 'inactive-students' && st.isActive) return false;
      if (query.metric === 'male-students' && g !== 'MALE') return false;
      if (query.metric === 'female-students' && g !== 'FEMALE') return false;
      if (
        query.metric === 'other-gender-students' &&
        (g === 'MALE' || g === 'FEMALE')
      ) {
        return false;
      }
      if (query.metric === 'students-with-cabins' && !hasCabin) return false;
      if (query.metric === 'students-without-cabins' && hasCabin) return false;
      if (
        query.metric === 'monthly-registrations' &&
        query.month &&
        toIstMonthKey(st.createdAt) !== query.month
      ) {
        return false;
      }
      if (query.hallId && !hasCabin) return false;

      return matchesSearch(
        q,
        st.fullName,
        st.studentRegId,
        st.email,
        st.studentProfile?.mobileNumber,
        allocMap.get(st.id)?.seatNumber,
      );
    });

    const mapped = await Promise.all(
      filtered.map(async (st) => {
        const photoDoc = st.documents[0];
        const photoUrl = photoDoc
          ? await getSignedObjectUrl(photoDoc.storageKey, photoDoc.mimeType, 300)
          : null;
        const alloc = allocMap.get(st.id);
        return {
          id: st.id,
          photoUrl,
          fullName: st.fullName,
          studentRegId: st.studentRegId ?? '—',
          gender: st.studentProfile?.gender?.trim() || 'Not Specified',
          mobileNumber: st.studentProfile?.mobileNumber ?? '—',
          email: st.email,
          registeredAt: st.createdAt.toISOString(),
          completionPercentage: st.studentProfile?.completionPercentage ?? 0,
          accountStatus: st.isActive ? 'Active' : 'Inactive',
          allocatedHall: alloc?.hallName ?? '—',
          cabinNumber: alloc?.seatNumber ?? '—',
          membershipStatus: st.memberships[0]?.status ?? 'None',
        };
      }),
    );

    const paged = paginateAndSort(mapped, query);
    return {
      metric: query.metric,
      title:
        query.metric === 'monthly-registrations' && query.month
          ? `${meta.title} (${query.month})`
          : meta.title,
      subtitle: meta.subtitle,
      category: 'students',
      ...paged,
      summary: [
        { label: 'Matching Students', value: paged.total },
        {
          label: 'Active Accounts',
          value: mapped.filter((r) => r.accountStatus === 'Active').length,
        },
        {
          label: 'With Allocated Cabin',
          value: mapped.filter((r) => r.cabinNumber !== '—').length,
        },
      ],
    };
  }

  // 2. CABINS CATEGORY
  if (meta.category === 'cabins') {
    const [halls, reservations] = await Promise.all([
      prisma.hall.findMany({
        where: query.hallId ? { id: query.hallId } : { isActive: true },
        orderBy: { displayOrder: 'asc' },
        include: {
          seats: {
            where: { isActive: true },
            orderBy: [{ rowIndex: 'asc' }, { colIndex: 'asc' }, { seatNumber: 'asc' }],
          },
        },
      }),
      prisma.seatReservation.findMany({
        where: {
          status: 'ACTIVE',
          ...(query.hallId ? { hallId: query.hallId } : {}),
          ...(query.timeSlotId ? { timeSlotId: query.timeSlotId } : {}),
          ...(query.metric === 'upcoming-confirmed-cabins' ||
          query.metric === 'upcoming-seats'
            ? { startDate: { gt: dayDate }, kind: 'CONFIRMED' }
            : { startDate: { lte: dayDate }, endDate: { gte: dayDate } }),
          booking: {
            bookingStatus: {
              in:
                query.metric === 'upcoming-confirmed-cabins' ||
                query.metric === 'upcoming-seats'
                  ? ['CONFIRMED']
                  : [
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
          timeSlot: { select: { name: true } },
          booking: {
            select: {
              id: true,
              bookingCode: true,
              bookingStatus: true,
              paymentStatus: true,
              depositVerificationStatus: true,
              startDate: true,
              endDate: true,
              plan: { select: { name: true } },
              student: {
                select: {
                  id: true,
                  fullName: true,
                  studentRegId: true,
                  studentProfile: { select: { mobileNumber: true } },
                  documents: {
                    where: { kind: 'PHOTO' },
                    select: { storageKey: true, mimeType: true },
                    take: 1,
                  },
                },
              },
            },
          },
        },
      }),
    ]);

    const resvBySeat = new Map<string, (typeof reservations)[number]>();
    for (const r of reservations) {
      const prev = resvBySeat.get(r.seatId);
      if (!prev || r.kind === 'CONFIRMED') {
        resvBySeat.set(r.seatId, r);
      }
    }

    const allCabinRows: Array<Record<string, unknown>> = [];
    for (const hall of halls) {
      for (const seat of hall.seats) {
        const resv = resvBySeat.get(seat.id);
        let cabinStatus = 'AVAILABLE';
        if (seat.status === 'MAINTENANCE' || hall.isUnderMaintenance) {
          cabinStatus = 'BLOCKED';
        } else if (resv) {
          cabinStatus =
            resv.kind === 'CONFIRMED' ? 'CONFIRMED' : 'TEMP_RESERVED';
        }

        if (query.metric === 'allocated-cabins' && cabinStatus !== 'CONFIRMED')
          continue;
        if (query.metric === 'available-cabins' && cabinStatus !== 'AVAILABLE')
          continue;
        if (
          query.metric === 'temp-reserved-cabins' &&
          cabinStatus !== 'TEMP_RESERVED'
        ) {
          continue;
        }
        if (query.metric === 'blocked-cabins' && cabinStatus !== 'BLOCKED')
          continue;
        if (
          (query.metric === 'upcoming-confirmed-cabins' ||
            query.metric === 'upcoming-seats') &&
          (!resv || resv.kind !== 'CONFIRMED')
        ) {
          continue;
        }

        const photoDoc = resv?.booking?.student.documents?.[0];
        const photoUrl = photoDoc
          ? await getSignedObjectUrl(photoDoc.storageKey, photoDoc.mimeType, 300)
          : null;
        const startDateIso =
          resv?.booking?.startDate.toISOString().slice(0, 10) ?? '—';
        const daysUntilStart =
          resv?.booking?.startDate
            ? Math.max(
                1,
                Math.ceil(
                  (resv.booking.startDate.getTime() - dayDate.getTime()) /
                    (24 * 60 * 60 * 1000),
                ),
              )
            : null;

        const row = {
          id: seat.id,
          hallId: hall.id,
          hallName: hall.name,
          hallCode: hall.code,
          cabinNumber: seat.seatNumber,
          cabinStatus:
            query.metric === 'upcoming-confirmed-cabins' ||
            query.metric === 'upcoming-seats'
              ? 'Upcoming'
              : cabinStatus,
          bookingId: resv?.booking?.id ?? null,
          bookingCode: resv?.booking?.bookingCode ?? '—',
          studentId: resv?.booking?.student.id ?? null,
          photoUrl,
          studentName: resv?.booking?.student.fullName ?? '—',
          studentRegId: resv?.booking?.student.studentRegId ?? '—',
          mobileNumber:
            resv?.booking?.student.studentProfile?.mobileNumber ?? '—',
          timeSlot: resv?.timeSlot.name ?? '—',
          planName: resv?.booking?.plan?.name ?? '—',
          startDate: startDateIso,
          endDate: resv?.booking?.endDate.toISOString().slice(0, 10) ?? '—',
          daysUntilStart,
          bookingStatus:
            query.metric === 'upcoming-confirmed-cabins' ||
            query.metric === 'upcoming-seats'
              ? 'Upcoming'
              : (resv?.booking?.bookingStatus ?? '—'),
          paymentStatus: resv?.booking?.paymentStatus ?? '—',
          depositStatus: resv?.booking?.depositVerificationStatus ?? '—',
          expiresAt: resv?.expiresAt ? resv.expiresAt.toISOString() : null,
        };

        if (
          matchesSearch(
            q,
            row.hallName,
            row.hallCode,
            row.cabinNumber,
            row.studentName,
            row.studentRegId,
            row.bookingCode,
          )
        ) {
          allCabinRows.push(row);
        }
      }
    }

    const paged = paginateAndSort(allCabinRows, query);
    return {
      metric: query.metric,
      title: meta.title,
      subtitle: meta.subtitle,
      category: 'cabins',
      ...paged,
      summary: [{ label: 'Matching Cabins', value: paged.total }],
    };
  }

  // 3. BOOKINGS CATEGORY
  if (meta.category === 'bookings') {
    const bookings = await prisma.booking.findMany({
      where: {
        student: { deletedAt: null },
        ...(query.hallId ? { hallId: query.hallId } : {}),
        ...(query.timeSlotId ? { timeSlotId: query.timeSlotId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        hall: { select: { name: true, code: true } },
        seat: { select: { seatNumber: true } },
        timeSlot: { select: { name: true } },
        plan: { select: { name: true } },
        student: { select: { id: true, fullName: true, studentRegId: true } },
      },
    });

    const filtered = bookings.filter((b) => {
      const snap = b.pricingSnapshot as Record<string, unknown> | null;
      const isRenewal = Boolean(snap?.isRenewal);

      if (query.metric === 'pending-bookings') {
        if (
          ![
            'CHECKOUT_HOLD',
            'PAYMENT_UNDER_REVIEW',
            'ADDITIONAL_INFO_REQUIRED',
          ].includes(b.bookingStatus)
        ) {
          return false;
        }
      } else if (query.metric === 'pending-renewals') {
        if (
          !isRenewal ||
          ![
            'CHECKOUT_HOLD',
            'PAYMENT_UNDER_REVIEW',
            'ADDITIONAL_INFO_REQUIRED',
          ].includes(b.bookingStatus)
        ) {
          return false;
        }
      } else if (query.metric === 'completed-renewals') {
        if (!isRenewal || b.bookingStatus !== 'CONFIRMED') return false;
      } else if (query.metric === 'monthly-bookings') {
        if (['CANCELLED', 'REJECTED', 'EXPIRED'].includes(b.bookingStatus)) {
          return false;
        }
        if (query.month && toIstMonthKey(b.createdAt) !== query.month) {
          return false;
        }
      }

      return matchesSearch(
        q,
        b.bookingCode,
        b.student.fullName,
        b.student.studentRegId,
        b.hall.name,
        b.seat.seatNumber,
      );
    });

    const mapped = filtered.map((b) => ({
      id: b.id,
      bookingCode: b.bookingCode,
      hallName: b.hall.name,
      cabinNumber: b.seat.seatNumber,
      cabinStatus: b.bookingStatus,
      studentId: b.student.id,
      studentName: b.student.fullName,
      studentRegId: b.student.studentRegId ?? '—',
      timeSlot: b.timeSlot.name,
      planName: b.plan.name,
      startDate: b.startDate.toISOString().slice(0, 10),
      endDate: b.endDate.toISOString().slice(0, 10),
      bookingStatus: b.bookingStatus,
      paymentStatus: b.paymentStatus,
      depositStatus: b.depositVerificationStatus,
      totalPayablePaise: b.totalPayablePaise,
      expiresAt: b.holdExpiresAt ? b.holdExpiresAt.toISOString() : null,
    }));

    const paged = paginateAndSort(mapped, query);
    return {
      metric: query.metric,
      title:
        query.metric === 'monthly-bookings' && query.month
          ? `${meta.title} (${query.month})`
          : meta.title,
      subtitle: meta.subtitle,
      category: 'bookings',
      ...paged,
      summary: [{ label: 'Matching Bookings', value: paged.total }],
    };
  }

  // 4. PAYMENTS CATEGORY
  if (meta.category === 'payments') {
    const payments = await prisma.payment.findMany({
      where: {
        deletedAt: null,
        user: { deletedAt: null },
        ...(query.hallId ? { booking: { hallId: query.hallId } } : {}),
        ...(query.timeSlotId
          ? { booking: { timeSlotId: query.timeSlotId } }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, fullName: true, studentRegId: true } },
        verifiedBy: { select: { fullName: true } },
        booking: {
          select: {
            id: true,
            bookingCode: true,
            baseFeePaise: true,
            extraChargesPaise: true,
            depositPaise: true,
            pricingSnapshot: true,
            hall: { select: { name: true } },
            seat: { select: { seatNumber: true } },
          },
        },
      },
    });

    const filtered = payments.filter((p) => {
      const effectiveAt = p.verifiedAt ?? p.createdAt;
      const snap = p.booking?.pricingSnapshot as Record<string, unknown> | null;
      const isRenewal = Boolean(snap?.isRenewal);

      if (
        ['pending-approvals', 'pending-payment-amount'].includes(query.metric)
      ) {
        if (!['PROOF_SUBMITTED', 'UNDER_VERIFICATION'].includes(p.status)) {
          return false;
        }
      } else if (query.metric === 'pending-cash-approvals') {
        if (
          !['PROOF_SUBMITTED', 'UNDER_VERIFICATION'].includes(p.status) ||
          p.method !== 'CASH'
        ) {
          return false;
        }
      } else if (query.metric === 'pending-upi-approvals') {
        if (
          !['PROOF_SUBMITTED', 'UNDER_VERIFICATION'].includes(p.status) ||
          p.method !== 'UPI_QR'
        ) {
          return false;
        }
      } else {
        if (p.status !== 'VERIFIED') return false;
        if (query.metric === 'current-month-revenue' && effectiveAt < monthStartUtc) {
          return false;
        }
        if (
          query.metric === 'today-revenue' &&
          (effectiveAt < todayStartUtc || effectiveAt > todayEndUtc)
        ) {
          return false;
        }
        if (
          [
            'cash-payments',
            'upi-payments',
            'approved-payments',
            'renewal-revenue',
          ].includes(query.metric) &&
          (effectiveAt < appliedRange.startUtc ||
            effectiveAt > appliedRange.endUtc)
        ) {
          return false;
        }
        if (query.metric === 'cash-payments' && p.method !== 'CASH') {
          return false;
        }
        if (query.metric === 'upi-payments' && p.method !== 'UPI_QR') {
          return false;
        }
        if (query.metric === 'renewal-revenue' && !isRenewal) {
          return false;
        }
        if (
          query.metric === 'monthly-revenue' &&
          query.month &&
          toIstMonthKey(effectiveAt) !== query.month
        ) {
          return false;
        }
      }

      return matchesSearch(
        q,
        p.user.fullName,
        p.user.studentRegId,
        p.transactionRef,
        p.receiptNumber,
        p.booking?.bookingCode,
      );
    });

    const mapped = filtered.map((p) => ({
      id: p.id,
      bookingId: p.bookingId,
      bookingCode: p.booking?.bookingCode ?? '—',
      studentId: p.user.id,
      studentName: p.user.fullName,
      studentRegId: p.user.studentRegId ?? '—',
      paymentReference: p.transactionRef ?? '—',
      receiptNumber: p.receiptNumber ?? '—',
      membershipFeePaise: p.booking?.baseFeePaise ?? 0,
      extraChargesPaise: p.booking?.extraChargesPaise ?? 0,
      depositPaise: p.booking?.depositPaise ?? 0,
      amountPaise: p.amountPaise,
      method: p.method,
      paymentDate: (p.verifiedAt ?? p.createdAt).toISOString(),
      status: p.status,
      verifiedBy: p.verifiedBy?.fullName ?? '—',
      hasReceipt: Boolean(p.receiptNumber),
    }));

    const totalAmountPaise = mapped.reduce((s, r) => s + r.amountPaise, 0);
    const paged = paginateAndSort(mapped, query);

    return {
      metric: query.metric,
      title:
        query.metric === 'monthly-revenue' && query.month
          ? `${meta.title} (${query.month})`
          : meta.title,
      subtitle: meta.subtitle,
      category: 'payments',
      ...paged,
      summary: [
        { label: 'Matching Payments', value: paged.total },
        { label: 'Total Amount', value: formatInr(totalAmountPaise) },
      ],
    };
  }

  // 5. DEPOSITS CATEGORY
  if (meta.category === 'deposits') {
    const deposits = await prisma.depositTransaction.findMany({
      where: {
        status: 'COLLECTED',
        createdAt: { gte: appliedRange.startUtc, lte: appliedRange.endUtc },
      },
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, fullName: true, studentRegId: true } },
        booking: {
          select: {
            id: true,
            bookingCode: true,
            hall: { select: { name: true } },
            seat: { select: { seatNumber: true } },
          },
        },
        processedBy: { select: { fullName: true } },
      },
    });

    const filtered = deposits.filter((d) =>
      matchesSearch(
        q,
        d.user.fullName,
        d.user.studentRegId,
        d.booking.bookingCode,
        d.remarks,
      ),
    );
    const mapped = filtered.map((d) => ({
      id: d.id,
      bookingId: d.bookingId,
      bookingCode: d.booking.bookingCode,
      studentId: d.user.id,
      studentName: d.user.fullName,
      studentRegId: d.user.studentRegId ?? '—',
      hallAndSeat: `${d.booking.hall.name} • ${d.booking.seat.seatNumber}`,
      amountPaise: d.amountPaise,
      status: d.status,
      recordedAt: d.createdAt.toISOString(),
      processedBy: d.processedBy?.fullName ?? '—',
      remarks: d.remarks ?? '—',
    }));
    const totalPaise = mapped.reduce((s, r) => s + r.amountPaise, 0);
    const paged = paginateAndSort(mapped, query);

    return {
      metric: query.metric,
      title: meta.title,
      subtitle: meta.subtitle,
      category: 'deposits',
      ...paged,
      summary: [
        { label: 'Deposits Held', value: paged.total },
        { label: 'Total Held Amount', value: formatInr(totalPaise) },
      ],
    };
  }

  // 6. REFUNDS CATEGORY
  if (meta.category === 'refunds') {
    const [refunds, refundedDeposits] = await Promise.all([
      prisma.refund.findMany({
        where: { status: 'COMPLETED' },
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, fullName: true, studentRegId: true } },
          booking: { select: { id: true, bookingCode: true } },
        },
      }),
      prisma.depositTransaction.findMany({
        where: {
          status: 'REFUNDED',
          createdAt: { gte: appliedRange.startUtc, lte: appliedRange.endUtc },
        },
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, fullName: true, studentRegId: true } },
          booking: { select: { id: true, bookingCode: true } },
        },
      }),
    ]);

    const items: Array<Record<string, unknown>> = [];
    for (const r of refunds) {
      const dt = r.processedAt ?? r.createdAt;
      if (dt < appliedRange.startUtc || dt > appliedRange.endUtc) continue;
      items.push({
        id: r.id,
        type: 'Refund',
        bookingId: r.bookingId,
        bookingCode: r.booking.bookingCode,
        studentId: r.user.id,
        studentName: r.user.fullName,
        studentRegId: r.user.studentRegId ?? '—',
        amountPaise: r.approvedAmountPaise ?? r.requestedAmountPaise,
        status: r.status,
        processedAt: dt.toISOString(),
        reference: r.transactionRef ?? '—',
      });
    }
    for (const d of refundedDeposits) {
      items.push({
        id: d.id,
        type: 'Deposit Refund',
        bookingId: d.bookingId,
        bookingCode: d.booking.bookingCode,
        studentId: d.user.id,
        studentName: d.user.fullName,
        studentRegId: d.user.studentRegId ?? '—',
        amountPaise: d.amountPaise,
        status: d.status,
        processedAt: (d.refundDate ?? d.createdAt).toISOString(),
        reference: d.refundRef ?? '—',
      });
    }

    const filtered = items.filter((it) =>
      matchesSearch(
        q,
        String(it.studentName),
        String(it.studentRegId),
        String(it.bookingCode),
        String(it.reference),
      ),
    );
    const totalPaise = filtered.reduce(
      (s, r) => s + Number(r.amountPaise ?? 0),
      0,
    );
    const paged = paginateAndSort(filtered, query);

    return {
      metric: query.metric,
      title: meta.title,
      subtitle: meta.subtitle,
      category: 'refunds',
      ...paged,
      summary: [
        { label: 'Completed Refunds', value: paged.total },
        { label: 'Total Refunded', value: formatInr(totalPaise) },
      ],
    };
  }

  // 7. MEMBERSHIPS CATEGORY
  const memberships = await prisma.membership.findMany({
    where: {
      user: { deletedAt: null },
      ...(query.hallId ? { hallId: query.hallId } : {}),
      ...(query.timeSlotId ? { timeSlotId: query.timeSlotId } : {}),
      ...(query.metric === 'expired-memberships'
        ? { status: 'EXPIRED' }
        : {
            status: { in: ['ACTIVE', 'EXPIRING_SOON'] },
            endDate: { gte: dayDate },
          }),
    },
    orderBy: { endDate: 'asc' },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
          studentRegId: true,
          documents: {
            where: { kind: 'PHOTO' },
            select: { storageKey: true, mimeType: true },
            take: 1,
          },
        },
      },
      hall: { select: { name: true, code: true } },
      seat: { select: { seatNumber: true } },
      plan: { select: { name: true, durationValue: true, durationUnit: true } },
      booking: {
        select: {
          id: true,
          bookingCode: true,
          baseFeePaise: true,
          extraChargesPaise: true,
          pricingSnapshot: true,
        },
      },
    },
  });

  const filteredMem = memberships.filter((m) => {
    const { durationValue, durationUnit, name } = m.plan;
    if (query.metric === 'monthly-plans' && !(durationUnit === 'MONTHS' && durationValue === 1)) {
      return false;
    }
    if (query.metric === 'three-month-plans' && !(durationUnit === 'MONTHS' && durationValue === 3)) {
      return false;
    }
    if (query.metric === 'six-month-plans' && !(durationUnit === 'MONTHS' && durationValue === 6)) {
      return false;
    }
    if (
      query.metric === 'custom-memberships' &&
      durationUnit === 'MONTHS' &&
      [1, 3, 6].includes(durationValue)
    ) {
      return false;
    }
    if (query.metric === 'expiring-today' && m.endDate.getTime() !== dayDate.getTime()) {
      return false;
    }
    if (
      query.metric === 'expiring-3-days' &&
      !(m.endDate >= dayDate && m.endDate <= threeDaysAhead)
    ) {
      return false;
    }
    if (
      query.metric === 'expiring-7-days' &&
      !(m.endDate >= dayDate && m.endDate <= weekAhead)
    ) {
      return false;
    }
    if (
      query.metric === 'plan-distribution' &&
      query.planName &&
      name !== query.planName
    ) {
      return false;
    }

    return matchesSearch(
      q,
      m.user.fullName,
      m.user.studentRegId,
      m.hall.name,
      m.seat.seatNumber,
      m.plan.name,
      m.booking.bookingCode,
    );
  });

  const mappedMem = await Promise.all(
    filteredMem.map(async (m) => {
      const photoDoc = m.user.documents[0];
      const photoUrl = photoDoc
        ? await getSignedObjectUrl(photoDoc.storageKey, photoDoc.mimeType, 300)
        : null;
      const remainingDays = Math.max(
        0,
        Math.ceil(
          (m.endDate.getTime() - dayDate.getTime()) / (24 * 60 * 60 * 1000),
        ) + 1,
      );
      const snap = m.booking.pricingSnapshot as Record<string, unknown> | null;
      return {
        id: m.id,
        bookingId: m.bookingId,
        bookingCode: m.booking.bookingCode,
        studentId: m.user.id,
        photoUrl,
        studentName: m.user.fullName,
        studentRegId: m.user.studentRegId ?? '—',
        hallName: m.hall.name,
        cabinNumber: m.seat.seatNumber,
        planName: m.plan.name,
        startDate: m.startDate.toISOString().slice(0, 10),
        endDate: m.endDate.toISOString().slice(0, 10),
        remainingDays: m.status === 'EXPIRED' ? 0 : remainingDays,
        membershipAmountPaise:
          m.booking.baseFeePaise + m.booking.extraChargesPaise,
        status: m.status,
        renewalStatus: Boolean(snap?.isRenewal) ? 'Renewed' : 'Initial',
      };
    }),
  );

  const pagedMem = paginateAndSort(mappedMem, query);
  return {
    metric: query.metric,
    title:
      query.metric === 'plan-distribution' && query.planName
        ? `${meta.title}: ${query.planName}`
        : meta.title,
    subtitle: meta.subtitle,
    category: 'memberships',
    ...pagedMem,
    summary: [{ label: 'Matching Memberships', value: pagedMem.total }],
  };
}

export async function exportAdminDashboardDetail(
  query: DashboardDetailQuery,
  format: 'xlsx' | 'pdf',
): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
  const result = await getAdminDashboardDetail({
    ...query,
    page: 1,
    limit: 1000,
  });

  const safeSlug = query.metric.replace(/[^a-z0-9-]/gi, '-');
  if (format === 'xlsx') {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(result.title.slice(0, 31));
    if (result.rows.length > 0) {
      const keys = Object.keys(result.rows[0]).filter(
        (k) => k !== 'photoUrl' && k !== 'id' && k !== 'bookingId' && k !== 'studentId' && k !== 'hallId',
      );
      ws.addRow(keys);
      for (const row of result.rows) {
        ws.addRow(keys.map((k) => row[k] ?? ''));
      }
    } else {
      ws.addRow(['Message']);
      ws.addRow(['No matching records found.']);
    }
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    return {
      buffer: buf,
      contentType:
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename: `sankalp-${safeSlug}.xlsx`,
    };
  }

  const doc = new PDFDocument({ margin: 36, size: 'A4' });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
  });

  doc.fontSize(16).text(`Sankalp Abhyasika — ${result.title}`);
  doc.moveDown(0.3);
  doc.fontSize(10).fillColor('#64748B').text(`${result.subtitle} (Total: ${result.total})`);
  doc.moveDown(0.8);
  doc.fillColor('#29384C').fontSize(9);

  if (result.rows.length === 0) {
    doc.text('No matching records found.');
  } else {
    const keys = Object.keys(result.rows[0])
      .filter(
        (k) =>
          k !== 'photoUrl' &&
          k !== 'id' &&
          k !== 'bookingId' &&
          k !== 'studentId' &&
          k !== 'hallId',
      )
      .slice(0, 6);
    for (const [idx, row] of result.rows.slice(0, 120).entries()) {
      const line = keys.map((k) => `${k}: ${String(row[k] ?? '—')}`).join(' | ');
      doc.text(`${idx + 1}. ${line}`);
      doc.moveDown(0.25);
    }
  }

  doc.end();
  const buffer = await done;
  return {
    buffer,
    contentType: 'application/pdf',
    filename: `sankalp-${safeSlug}.pdf`,
  };
}
