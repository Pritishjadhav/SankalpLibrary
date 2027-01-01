import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  Armchair,
  ArrowRight,
  Award,
  BadgeCheck,
  Banknote,
  BarChart3,
  Bell,
  Building2,
  Calendar,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  IndianRupee,
  LayoutDashboard,
  Loader2,
  Lock,
  RefreshCw,
  Settings,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  UserCog,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { HallFloorPlan, type FloorPlanSeat } from '../../components/HallFloorPlan';
import { AnimatedCounter } from '../../components/MotionPrimitives';
import { useNotifications } from '../../context/NotificationContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import type { DashboardNavItem } from '../../layouts/DashboardLayout';
import { apiFetch } from '../../services/apiClient';
import { cn } from '../../utils/cn';

export const ADMIN_NAV_ITEMS: DashboardNavItem[] = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/students', label: 'Student Management', icon: Users },
  { to: '/admin/halls', label: 'Hall & Seat Management', icon: Armchair },
  { to: '/admin/bookings', label: 'Booking Management', icon: CalendarCheck },
  { to: '/admin/plans', label: 'Membership Plans', icon: Award },
  { to: '/admin/payments', label: 'Payment Management', icon: CreditCard },
  {
    to: '/admin/payment-approvals',
    label: 'Payment Approvals',
    icon: BadgeCheck,
  },
  {
    to: '/admin/cancellation-requests',
    label: 'Cancellation Requests',
    icon: XCircle,
  },
  { to: '/admin/payment-settings', label: 'Payment Settings', icon: Settings },
  { to: '/admin/reports', label: 'Reports & Analytics', icon: BarChart3 },
  { to: '/admin/admins', label: 'Admin Management', icon: UserCog },
  { to: '/admin/notifications', label: 'Notifications', icon: Bell },
  { to: '/admin/profile', label: 'Admin Profile', icon: ShieldCheck },
];

type DatePreset =
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'this_month'
  | 'last_month'
  | 'this_year'
  | 'custom';

interface HallOccupancyItem {
  id: string;
  code: string;
  name: string;
  genderEligibility: 'BOYS_AND_GIRLS' | 'BOYS_ONLY' | 'GIRLS_ONLY';
  totalCabins: number;
  availableCabins: number;
  confirmedBookedCabins: number;
  upcomingConfirmedCabins?: number;
  tempReservedCabins: number;
  blockedCabins: number;
  boysActiveBookings: number;
  girlsActiveBookings: number;
  otherActiveBookings: number;
  occupancyPct: number;
  remainingCapacity: number;
}

interface OpsStatsResponse {
  success: boolean;
  stats: {
    totalStudents: number;
    totalActiveStudents: number;
    totalInactiveStudents: number;
    completedProfiles: number;
    incompleteProfiles: number;
    newRegistrationsThisMonth: number;
    registeredBoys: number;
    registeredGirls: number;
    registeredOtherGender: number;
    studentsWithAllocatedCabins: number;
    studentsWithoutAllocatedCabins: number;
    studentsWithActiveMemberships: number;
    boysWithActiveMemberships: number;
    girlsWithActiveMemberships: number;
    boysWithoutActiveBookings: number;
    girlsWithoutActiveBookings: number;
    totalHalls: number;
    totalSeats: number;
    availableSeats: number;
    confirmedOccupiedSeats: number;
    upcomingSeats?: number;
    tempReservedSeats: number;
    maintenanceSeats: number;
    overallOccupancyPct: number;
    activeMemberships: number;
    upcomingMemberships: number;
    expiringMemberships: number;
    expiredMemberships: number;
    pendingBookingRequests: number;
    pendingVerifications: number;
    pendingCashApprovals: number;
    pendingUpiApprovals: number;
    pendingRenewalRequests: number;
    completedRenewals: number;
    rejectedPaymentsCount: number;
    unreadAdminNotifications: number;
    confirmedBookings: number;
    cancelledBookings: number;
  };
  membershipOverview: {
    activeMemberships: number;
    monthlyMemberships: number;
    threeMonthMemberships: number;
    sixMonthMemberships: number;
    customMemberships: number;
    expiringToday: number;
    expiringWithin3Days: number;
    expiringWithin7Days: number;
    expiredMemberships: number;
    pendingRenewalRequests: number;
    completedRenewals: number;
  };
  financialOverview: {
    totalRevenuePaise: number;
    currentMonthRevenuePaise: number;
    todayRevenuePaise: number;
    filteredRevenuePaise: number;
    totalCashPaymentsPaise: number;
    totalCashCount: number;
    totalUpiPaymentsPaise: number;
    totalUpiCount: number;
    totalApprovedPaymentsPaise: number;
    totalApprovedCount: number;
    pendingPaymentAmountPaise: number;
    totalSecurityDepositsPaise: number;
    refundedAmountPaise: number;
    renewalRevenuePaise: number;
    appliedRange: {
      preset: string;
      fromIso: string;
      toIso: string;
    };
  };
  analytics: {
    monthlyRevenue: Array<{ month: string; monthKey?: string; revenueInr: number }>;
    monthlyRegistrations: Array<{ month: string; monthKey?: string; count: number }>;
    monthlyBookings: Array<{ month: string; monthKey?: string; count: number }>;
    planDistribution: Array<{ name: string; count: number }>;
    cashVsUpi: {
      cashInr: number;
      upiInr: number;
      cashCount: number;
      upiCount: number;
    };
  };
  halls: HallOccupancyItem[];
}

interface AdminHallSeatsResponse {
  success: boolean;
  hall: {
    id: string;
    code: string;
    name: string;
    totalCapacity: number;
    seatLayout?: {
      aisleAfterCols: number[];
      entranceLabel: string;
    } | null;
  };
  seats: Array<
    FloorPlanSeat & {
      occupant: {
        bookingId: string;
        bookingCode: string;
        bookingStatus: string;
        paymentStatus: string;
        studentUserId: string;
        studentName: string;
        studentRegId: string | null;
        planName: string;
        startDate: string;
        endDate: string;
      } | null;
    }
  >;
}

function formatInr(paise: number): string {
  const inr = Math.round(paise / 100);
  return `₹${inr.toLocaleString('en-IN')}`;
}

function formatIstDate(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

function GenderDonutChart({
  boys,
  girls,
  other,
}: {
  boys: number;
  girls: number;
  other: number;
}) {
  const total = boys + girls + other;
  const radius = 40;
  const circumference = 2 * Math.PI * radius;

  if (total === 0) {
    return (
      <div className="flex h-32 w-32 items-center justify-center rounded-full border border-dashed border-[#CBD5E1] text-[11px] text-[#94A3B8]">
        No students
      </div>
    );
  }

  const boysLen = (boys / total) * circumference;
  const girlsLen = (girls / total) * circumference;
  const otherLen = (other / total) * circumference;

  return (
    <div className="relative flex h-32 w-32 shrink-0 items-center justify-center">
      <svg viewBox="0 0 104 104" className="h-full w-full -rotate-90">
        <circle
          cx="52"
          cy="52"
          r={radius}
          fill="none"
          stroke="#F1F5F9"
          strokeWidth="13"
        />
        {boys > 0 ? (
          <circle
            cx="52"
            cy="52"
            r={radius}
            fill="none"
            stroke="#477BC4"
            strokeWidth="13"
            strokeDasharray={`${boysLen} ${circumference}`}
            strokeDashoffset={0}
          />
        ) : null}
        {girls > 0 ? (
          <circle
            cx="52"
            cy="52"
            r={radius}
            fill="none"
            stroke="#D96B8A"
            strokeWidth="13"
            strokeDasharray={`${girlsLen} ${circumference}`}
            strokeDashoffset={-boysLen}
          />
        ) : null}
        {other > 0 ? (
          <circle
            cx="52"
            cy="52"
            r={radius}
            fill="none"
            stroke="#94A3B8"
            strokeWidth="13"
            strokeDasharray={`${otherLen} ${circumference}`}
            strokeDashoffset={-(boysLen + girlsLen)}
          />
        ) : null}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="tabular-nums-jakarta text-lg font-bold text-[#29384C]">
          {total}
        </span>
        <span className="text-[10px] font-medium text-[#64748B]">Students</span>
      </div>
    </div>
  );
}

function MiniBarChart({
  title,
  items,
  barColor,
  valuePrefix = '',
}: {
  title: string;
  items: Array<{ label: string; value: number; to: string }>;
  barColor: string;
  valuePrefix?: string;
}) {
  const maxVal = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="rounded-[18px] border border-[#E3EAF2] bg-[#FFFFFF] p-4 shadow-xs">
      <h3 className="text-xs font-bold text-[#29384C]">{title}</h3>
      <div className="mt-4 flex h-32 items-end justify-between gap-2">
        {items.map((item) => {
          const heightPct = Math.max(6, Math.round((item.value / maxVal) * 100));
          return (
            <Link
              key={item.label}
              to={item.to}
              title={`View ${title} for ${item.label}`}
              className="group flex flex-1 cursor-pointer flex-col items-center gap-1.5 rounded-lg p-0.5 transition-colors hover:bg-[#F4F8FF]"
            >
              <span className="tabular-nums-jakarta text-[10px] font-semibold text-[#64748B] group-hover:text-[#477BC4]">
                {valuePrefix}
                {item.value.toLocaleString('en-IN')}
              </span>
              <div className="flex h-20 w-full items-end justify-center rounded-md bg-[#F8FAFC] px-1">
                <div
                  className={cn('w-full max-w-[26px] rounded-t-md transition-all duration-300 group-hover:opacity-85', barColor)}
                  style={{ height: `${heightPct}%` }}
                />
              </div>
              <span className="text-[10px] font-medium text-[#64748B] group-hover:text-[#29384C]">
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

const DATE_PRESETS: Array<{ value: DatePreset; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'this_week', label: 'This Week' },
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'this_year', label: 'This Year' },
  { value: 'custom', label: 'Custom Range' },
];

export default function AdminDashboardPage() {
  const [searchParams] = useSearchParams();
  const { notifications } = useNotifications();
  const prefersReducedMotion = useReducedMotion();
  const [data, setData] = useState<OpsStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [datePreset, setDatePreset] = useState<DatePreset>(
    (searchParams.get('datePreset') as DatePreset) || 'this_month',
  );
  const [customFrom, setCustomFrom] = useState(searchParams.get('from') || '');
  const [customTo, setCustomTo] = useState(searchParams.get('to') || '');

  const rangeQuery = (() => {
    const p = new URLSearchParams({ datePreset });
    if (datePreset === 'custom' && customFrom && customTo) {
      p.set('from', customFrom);
      p.set('to', customTo);
    }
    return p.toString();
  })();

  // Interactive Hall Layout Modal
  const [modalHall, setModalHall] = useState<HallOccupancyItem | null>(null);
  const [hallSeatsData, setHallSeatsData] =
    useState<AdminHallSeatsResponse | null>(null);
  const [hallSeatsLoading, setHallSeatsLoading] = useState(false);
  const [selectedCabin, setSelectedCabin] = useState<
    AdminHallSeatsResponse['seats'][number] | null
  >(null);
  const statsRequestIdRef = useRef(0);

  const fetchStats = useCallback(async () => {
    const reqId = ++statsRequestIdRef.current;
    const params = new URLSearchParams({ datePreset });
    if (datePreset === 'custom' && customFrom && customTo) {
      params.set('from', customFrom);
      params.set('to', customTo);
    }
    const url = `/api/admin/ops/stats?${params.toString()}`;
    const maxAttempts = 3;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const res = await apiFetch<OpsStatsResponse>(url, {
          cache: 'no-store',
        });
        if (reqId !== statsRequestIdRef.current) return;
        setData(res);
        setError('');
        setLoading(false);
        return;
      } catch (err) {
        if (reqId !== statsRequestIdRef.current) return;
        const status = (err as { status?: number } | undefined)?.status;
        const isTransient =
          status === undefined || status === 0 || status >= 500;
        if (isTransient && attempt < maxAttempts) {
          await new Promise((r) => globalThis.setTimeout(r, 500 * attempt));
          continue;
        }
        setError(
          err instanceof Error
            ? err.message
            : 'Failed to load dashboard statistics.',
        );
        setLoading(false);
        return;
      }
    }
  }, [datePreset, customFrom, customTo]);

  useEffect(() => {
    void fetchStats();
    const timer = window.setInterval(() => {
      void fetchStats();
    }, 30_000);
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void fetchStats();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [fetchStats]);

  // Auto-refresh whenever a real-time SSE notification arrives
  const latestNotifId = notifications[0]?.id;
  useEffect(() => {
    if (latestNotifId) {
      void fetchStats();
    }
  }, [latestNotifId, fetchStats]);

  const openHallModal = async (hall: HallOccupancyItem) => {
    setModalHall(hall);
    setSelectedCabin(null);
    setHallSeatsLoading(true);
    try {
      const res = await apiFetch<AdminHallSeatsResponse>(
        `/api/admin/ops/halls/${hall.id}/seats`,
        { cache: 'no-store' },
      );
      setHallSeatsData(res);
    } catch {
      setHallSeatsData(null);
    } finally {
      setHallSeatsLoading(false);
    }
  };

  useEffect(() => {
    if (!modalHall) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalHall(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [modalHall]);

  const s = data?.stats;
  const fin = data?.financialOverview;
  const mem = data?.membershipOverview;
  const an = data?.analytics;

  return (
    <DashboardLayout title="Admin Dashboard" navItems={ADMIN_NAV_ITEMS}>
      <div className="space-y-6">
        {error ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                void fetchStats();
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#FCA5A5] bg-white px-3 py-1.5 text-xs font-semibold text-[#991B1B] hover:bg-[#FEF2F2]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        ) : null}

        {loading ? (
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-[18px] border border-[#E3EAF2] bg-[#FFFFFF]"
              />
            ))}
          </div>
        ) : !s || !fin || !mem || !an ? (
          <div className="rounded-2xl border border-[#E3EAF2] bg-white p-6 text-center text-xs text-[#64748B]">
            <p>Unable to display dashboard metrics right now.</p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                void fetchStats();
              }}
              className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#477BC4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3A68A9]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Loading Dashboard
            </button>
          </div>
        ) : (
          <>
            {/* 1. Library Overview */}
            <section aria-label="Library Overview" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold tracking-tight text-[#29384C]">
                  Library Overview
                </h2>
                <span className="text-[11px] font-medium text-[#64748B]">
                  Live database totals • {s.overallOccupancyPct}% occupied
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {[
                  {
                    label: 'Registered Students',
                    value: s.totalStudents,
                    to: '/admin/dashboard/details/registered-students',
                    icon: Users,
                    tone: 'bg-[#E4EDFA] text-[#477BC4]',
                  },
                  {
                    label: 'Active Students',
                    value: s.totalActiveStudents,
                    to: '/admin/dashboard/details/active-students',
                    icon: UserCheck,
                    tone: 'bg-[#ECFDF5] text-[#059669]',
                  },
                  {
                    label: 'Inactive Students',
                    value: s.totalInactiveStudents,
                    to: '/admin/dashboard/details/inactive-students',
                    icon: Lock,
                    tone: 'bg-[#F1F5F9] text-[#64748B]',
                  },
                  {
                    label: 'Male Students',
                    value: s.registeredBoys,
                    to: '/admin/dashboard/details/male-students',
                    icon: Users,
                    tone: 'bg-[#F4F8FF] text-[#477BC4]',
                  },
                  {
                    label: 'Female Students',
                    value: s.registeredGirls,
                    to: '/admin/dashboard/details/female-students',
                    icon: Users,
                    tone: 'bg-[#FCE7F3] text-[#BE185D]',
                  },
                  {
                    label: 'With Allocated Cabins',
                    value: s.studentsWithAllocatedCabins,
                    to: '/admin/dashboard/details/students-with-cabins',
                    icon: Armchair,
                    tone: 'bg-[#E4EDFA] text-[#477BC4]',
                  },
                  {
                    label: 'Without Cabins',
                    value: s.studentsWithoutAllocatedCabins,
                    to: '/admin/dashboard/details/students-without-cabins',
                    icon: Users,
                    tone: 'bg-[#F8FAFC] text-[#64748B]',
                  },
                  {
                    label: 'Total Cabins',
                    value: s.totalSeats,
                    to: '/admin/dashboard/details/total-cabins',
                    icon: Building2,
                    tone: 'bg-[#E4EDFA] text-[#477BC4]',
                  },
                  {
                    label: 'Allocated Cabins',
                    value: s.confirmedOccupiedSeats,
                    to: '/admin/dashboard/details/allocated-cabins',
                    icon: Armchair,
                    tone: 'bg-[#FEE2E2] text-[#DC2626]',
                  },
                  {
                    label: 'Upcoming Seats',
                    value: s.upcomingSeats ?? s.upcomingMemberships ?? 0,
                    to: '/admin/dashboard/details/upcoming-seats',
                    icon: CalendarClock,
                    tone: 'bg-[#F3E8FF] text-[#7E22CE]',
                  },
                  {
                    label: 'Available Cabins',
                    value: s.availableSeats,
                    to: '/admin/dashboard/details/available-cabins',
                    icon: CheckCircle2,
                    tone: 'bg-[#ECFDF5] text-[#059669]',
                  },
                  {
                    label: 'Temporarily Reserved',
                    value: s.tempReservedSeats,
                    to: '/admin/dashboard/details/temp-reserved-cabins',
                    icon: Clock,
                    tone: 'bg-[#FEF3C7] text-[#D97706]',
                  },
                  {
                    label: 'Pending Bookings',
                    value: s.pendingBookingRequests,
                    to: '/admin/dashboard/details/pending-bookings',
                    icon: CalendarCheck,
                    tone: 'bg-[#FEF3C7] text-[#B45309]',
                  },
                  {
                    label: 'Pending Approvals',
                    value: s.pendingVerifications,
                    to: '/admin/dashboard/details/pending-approvals',
                    icon: BadgeCheck,
                    tone: 'bg-[#FEF3C7] text-[#D97706]',
                  },
                  {
                    label: 'Active Memberships',
                    value: s.activeMemberships,
                    to: '/admin/dashboard/details/active-memberships',
                    icon: Award,
                    tone: 'bg-[#ECFDF5] text-[#059669]',
                  },
                  {
                    label: 'Expired Memberships',
                    value: s.expiredMemberships,
                    to: '/admin/dashboard/details/expired-memberships',
                    icon: Lock,
                    tone: 'bg-[#FEE2E2] text-[#B91C1C]',
                  },
                  {
                    label: 'Expiring Within 7d',
                    value: s.expiringMemberships,
                    to: '/admin/dashboard/details/expiring-7-days',
                    icon: Clock,
                    tone: 'bg-[#FFFBEB] text-[#B45309]',
                  },
                ].map((card) => {
                  const Icon = card.icon;
                  return (
                    <Link
                      key={card.label}
                      to={card.to}
                      className="group flex cursor-pointer items-center gap-3 rounded-[16px] border border-[#E3EAF2] bg-[#FFFFFF] p-3.5 shadow-xs transition-all hover:border-[#477BC4]/50 hover:shadow-sm"
                    >
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${card.tone}`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] leading-tight font-medium text-[#64748B] group-hover:text-[#477BC4]">
                          {card.label}
                        </p>
                        <p className="tabular-nums-jakarta mt-0.5 text-lg font-bold text-[#29384C]">
                          <AnimatedCounter target={card.value} />
                        </p>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#CBD5E1] transition-transform group-hover:translate-x-0.5 group-hover:text-[#477BC4]" />
                    </Link>
                  );
                })}
              </div>
            </section>

            {/* 2. Pending Administrative Actions */}
            <section
              aria-label="Pending Administrative Actions"
              className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-5 shadow-xs"
            >
              <div className="mb-3.5 flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#29384C]">
                  Pending Administrative Actions
                </h2>
                <span className="text-[11px] font-medium text-[#64748B]">
                  Click any item to review
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  {
                    label: 'Pending Seat Booking Requests',
                    count: s.pendingBookingRequests,
                    to: '/admin/dashboard/details/pending-bookings',
                    tone: 'text-[#B45309] bg-[#FFFBEB] border-[#FDE68A]',
                  },
                  {
                    label: 'Pending Cash Payment Approvals',
                    count: s.pendingCashApprovals,
                    to: '/admin/payment-approvals?tab=pending&method=CASH',
                    tone: 'text-[#D97706] bg-[#FEF3C7]/60 border-[#FDE68A]',
                  },
                  {
                    label: 'Pending UPI Payment Approvals',
                    count: s.pendingUpiApprovals,
                    to: '/admin/payment-approvals?tab=pending&method=UPI_QR',
                    tone: 'text-[#477BC4] bg-[#F4F8FF] border-[#D4E2F4]',
                  },
                  {
                    label: 'Pending Membership Renewals',
                    count: s.pendingRenewalRequests,
                    to: '/admin/dashboard/details/pending-renewals',
                    tone: 'text-[#5B4BB7] bg-[#F1EDFA] border-[#DDD6FE]',
                  },
                  {
                    label: 'Upcoming Membership Expirations',
                    count: s.expiringMemberships,
                    to: '/admin/dashboard/details/expiring-7-days',
                    tone: 'text-[#B45309] bg-[#FFFBEB] border-[#FDE68A]',
                  },
                  {
                    label: 'Unread Admin Notifications',
                    count: s.unreadAdminNotifications,
                    to: '/admin/notifications',
                    tone: 'text-[#477BC4] bg-[#E4EDFA]/70 border-[#D4E2F4]',
                  },
                ].map((action) => (
                  <Link
                    key={action.label}
                    to={action.to}
                    className="group flex items-center justify-between gap-3 rounded-xl border border-[#E3EAF2] bg-[#FAFBFD] px-4 py-3 transition-colors hover:border-[#477BC4]/45 hover:bg-[#F4F8FF]"
                  >
                    <span className="text-xs font-semibold text-[#29384C] group-hover:text-[#477BC4]">
                      {action.label}
                    </span>
                    <span className="flex items-center gap-2">
                      <span
                        className={cn(
                          'tabular-nums-jakarta rounded-full border px-2.5 py-0.5 text-xs font-bold',
                          action.tone,
                        )}
                      >
                        {action.count}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-[#94A3B8] transition-transform group-hover:translate-x-0.5 group-hover:text-[#477BC4]" />
                    </span>
                  </Link>
                ))}
              </div>
            </section>

            {/* 3. Hall-Wise Seat Information */}
            <section
              aria-label="Hall-Wise Seat Information"
              className="space-y-3"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#29384C]">
                  Hall-Wise Seat Information
                </h2>
                <Link
                  to="/admin/halls"
                  className="text-xs font-semibold text-[#477BC4] hover:underline"
                >
                  Full Hall Management →
                </Link>
              </div>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {data.halls.map((hall) => {
                  const isCombined = hall.genderEligibility === 'BOYS_AND_GIRLS';
                  const isBoys = hall.genderEligibility === 'BOYS_ONLY';
                  return (
                    <div
                      key={hall.id}
                      className="flex flex-col justify-between rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-5 shadow-xs"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            to={`/admin/halls?hallId=${hall.id}`}
                            className="group cursor-pointer"
                          >
                            <p className="text-[11px] font-bold tracking-wide text-[#477BC4] uppercase">
                              {hall.code} •{' '}
                              {isCombined
                                ? 'Combined Study Hall'
                                : isBoys
                                  ? 'Boys Only'
                                  : 'Girls Only'}
                            </p>
                            <h3 className="mt-0.5 text-base font-bold text-[#29384C] group-hover:text-[#477BC4]">
                              {hall.name}
                            </h3>
                          </Link>
                          <span className="tabular-nums-jakarta rounded-full bg-[#E4EDFA] px-2.5 py-0.5 text-xs font-bold text-[#477BC4]">
                            {hall.occupancyPct}% Occupied
                          </span>
                        </div>

                        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                          <div
                            className="h-full rounded-full bg-[#477BC4] transition-all duration-500"
                            style={{ width: `${hall.occupancyPct}%` }}
                          />
                        </div>

                        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                          <Link
                            to={`/admin/dashboard/details/total-cabins?hallId=${hall.id}`}
                            className="flex justify-between border-b border-[#F1F5F9] pb-1 hover:text-[#477BC4]"
                          >
                            <dt className="text-[#64748B]">Total Cabins</dt>
                            <dd className="tabular-nums-jakarta font-bold text-[#29384C]">
                              {hall.totalCabins}
                            </dd>
                          </Link>
                          <Link
                            to={`/admin/dashboard/details/allocated-cabins?hallId=${hall.id}`}
                            className="flex justify-between border-b border-[#F1F5F9] pb-1 hover:text-[#477BC4]"
                          >
                            <dt className="text-[#64748B]">Allocated</dt>
                            <dd className="tabular-nums-jakarta font-bold text-[#DC2626]">
                              {hall.confirmedBookedCabins}
                            </dd>
                          </Link>
                          <Link
                            to={`/admin/dashboard/details/available-cabins?hallId=${hall.id}`}
                            className="flex justify-between border-b border-[#F1F5F9] pb-1 hover:text-[#477BC4]"
                          >
                            <dt className="text-[#64748B]">Available</dt>
                            <dd className="tabular-nums-jakarta font-bold text-[#059669]">
                              {hall.availableCabins}
                            </dd>
                          </Link>
                          <Link
                            to={`/admin/dashboard/details/temp-reserved-cabins?hallId=${hall.id}`}
                            className="flex justify-between border-b border-[#F1F5F9] pb-1 hover:text-[#477BC4]"
                          >
                            <dt className="text-[#64748B]">Temp Reserved</dt>
                            <dd className="tabular-nums-jakarta font-bold text-[#D97706]">
                              {hall.tempReservedCabins}
                            </dd>
                          </Link>
                          {(hall.upcomingConfirmedCabins ?? 0) > 0 ? (
                            <Link
                              to={`/admin/dashboard/details/upcoming-confirmed-cabins?hallId=${hall.id}`}
                              className="col-span-2 flex justify-between border-b border-[#F1F5F9] pb-1 hover:text-[#477BC4]"
                            >
                              <dt className="text-[#64748B]">
                                Upcoming Confirmed
                              </dt>
                              <dd className="tabular-nums-jakarta font-bold text-[#3730A3]">
                                {hall.upcomingConfirmedCabins}
                              </dd>
                            </Link>
                          ) : null}
                          {isCombined ? (
                            <>
                              <div className="flex justify-between pt-0.5">
                                <dt className="text-[#64748B]">
                                  Male Students
                                </dt>
                                <dd className="tabular-nums-jakarta font-semibold text-[#477BC4]">
                                  {hall.boysActiveBookings}
                                </dd>
                              </div>
                              <div className="flex justify-between pt-0.5">
                                <dt className="text-[#64748B]">
                                  Female Students
                                </dt>
                                <dd className="tabular-nums-jakarta font-semibold text-[#BE185D]">
                                  {hall.girlsActiveBookings}
                                </dd>
                              </div>
                            </>
                          ) : null}
                        </dl>
                      </div>

                      <button
                        type="button"
                        onClick={() => void openHallModal(hall)}
                        className="mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#D4E2F4] bg-[#F4F8FF] px-3.5 py-2 text-xs font-semibold text-[#477BC4] transition-colors hover:bg-[#477BC4] hover:text-white"
                      >
                        <Armchair className="h-3.5 w-3.5" />
                        <span>View Hall Layout</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 4. Financial Overview */}
            <section
              aria-label="Financial Overview"
              className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-5 shadow-xs"
            >
              <div className="flex flex-col justify-between gap-3 border-b border-[#E3EAF2] pb-4 lg:flex-row lg:items-center">
                <div>
                  <h2 className="text-sm font-bold text-[#29384C]">
                    Financial Overview
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[#64748B]">
                    Verified collections only ({fin.appliedRange.fromIso} to{' '}
                    {fin.appliedRange.toIso})
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {DATE_PRESETS.map((p) => (
                    <button
                      key={p.value}
                      type="button"
                      onClick={() => setDatePreset(p.value)}
                      className={cn(
                        'cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors',
                        datePreset === p.value
                          ? 'bg-[#477BC4] text-white'
                          : 'border border-[#E3EAF2] bg-[#FAFBFD] text-[#64748B] hover:bg-[#F4F8FF]',
                      )}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {datePreset === 'custom' ? (
                <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-[#E3EAF2] bg-[#F4F8FF]/60 p-3 text-xs">
                  <label className="flex items-center gap-1.5 font-medium text-[#29384C]">
                    <Calendar className="h-3.5 w-3.5 text-[#477BC4]" />
                    From:
                    <input
                      type="date"
                      value={customFrom}
                      onChange={(e) => setCustomFrom(e.target.value)}
                      className="rounded-lg border border-[#E3EAF2] bg-white px-2.5 py-1 text-xs"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 font-medium text-[#29384C]">
                    To:
                    <input
                      type="date"
                      value={customTo}
                      onChange={(e) => setCustomTo(e.target.value)}
                      className="rounded-lg border border-[#E3EAF2] bg-white px-2.5 py-1 text-xs"
                    />
                  </label>
                </div>
              ) : null}

              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {[
                  {
                    label: 'Total Revenue (All-Time)',
                    val: formatInr(fin.totalRevenuePaise),
                    to: `/admin/dashboard/details/total-revenue?${rangeQuery}`,
                    icon: IndianRupee,
                    tone: 'text-[#059669] bg-[#ECFDF5]',
                  },
                  {
                    label: 'Current Month Revenue',
                    val: formatInr(fin.currentMonthRevenuePaise),
                    to: `/admin/dashboard/details/current-month-revenue?${rangeQuery}`,
                    icon: TrendingUp,
                    tone: 'text-[#477BC4] bg-[#E4EDFA]',
                  },
                  {
                    label: "Today's Revenue",
                    val: formatInr(fin.todayRevenuePaise),
                    to: `/admin/dashboard/details/today-revenue?${rangeQuery}`,
                    icon: IndianRupee,
                    tone: 'text-[#477BC4] bg-[#F4F8FF]',
                  },
                  {
                    label: 'Cash Payments (Range)',
                    val: `${formatInr(fin.totalCashPaymentsPaise)} (${fin.totalCashCount})`,
                    to: `/admin/dashboard/details/cash-payments?${rangeQuery}`,
                    icon: Banknote,
                    tone: 'text-[#059669] bg-[#ECFDF5]',
                  },
                  {
                    label: 'UPI Payments (Range)',
                    val: `${formatInr(fin.totalUpiPaymentsPaise)} (${fin.totalUpiCount})`,
                    to: `/admin/dashboard/details/upi-payments?${rangeQuery}`,
                    icon: CreditCard,
                    tone: 'text-[#477BC4] bg-[#E4EDFA]',
                  },
                  {
                    label: 'Approved Payments',
                    val: `${formatInr(fin.totalApprovedPaymentsPaise)} (${fin.totalApprovedCount})`,
                    to: `/admin/dashboard/details/approved-payments?${rangeQuery}`,
                    icon: CheckCircle2,
                    tone: 'text-[#059669] bg-[#ECFDF5]',
                  },
                  {
                    label: 'Pending Payment Amount',
                    val: formatInr(fin.pendingPaymentAmountPaise),
                    to: `/admin/dashboard/details/pending-payment-amount?${rangeQuery}`,
                    icon: Clock,
                    tone: 'text-[#D97706] bg-[#FEF3C7]',
                  },
                  {
                    label: 'Security Deposits Held',
                    val: formatInr(fin.totalSecurityDepositsPaise),
                    to: `/admin/dashboard/details/security-deposits-held?${rangeQuery}`,
                    icon: ShieldCheck,
                    tone: 'text-[#5B4BB7] bg-[#F1EDFA]',
                  },
                  {
                    label: 'Refunded Amount',
                    val: formatInr(fin.refundedAmountPaise),
                    to: `/admin/dashboard/details/refunded-amount?${rangeQuery}`,
                    icon: RefreshCw,
                    tone: 'text-[#DC2626] bg-[#FEE2E2]',
                  },
                  {
                    label: 'Renewal Revenue (Range)',
                    val: formatInr(fin.renewalRevenuePaise),
                    to: `/admin/dashboard/details/renewal-revenue?${rangeQuery}`,
                    icon: Award,
                    tone: 'text-[#477BC4] bg-[#E4EDFA]',
                  },
                ].map((f) => {
                  const Icon = f.icon;
                  return (
                    <Link
                      key={f.label}
                      to={f.to}
                      className="group cursor-pointer rounded-xl border border-[#E3EAF2] bg-[#FAFBFD] p-3.5 transition-all hover:border-[#477BC4]/50 hover:bg-white hover:shadow-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${f.tone}`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                          <p className="truncate text-[11px] font-medium text-[#64748B] group-hover:text-[#477BC4]">
                            {f.label}
                          </p>
                        </div>
                        <ArrowRight className="h-3 w-3 shrink-0 text-[#CBD5E1] group-hover:text-[#477BC4]" />
                      </div>
                      <p className="tabular-nums-jakarta mt-2 text-sm font-bold text-[#29384C]">
                        {f.val}
                      </p>
                    </Link>
                  );
                })}
              </div>
            </section>

            {/* 5. Membership Overview */}
            <section
              aria-label="Membership Overview"
              className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-5 shadow-xs"
            >
              <div className="mb-3.5 flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#29384C]">
                  Membership Overview
                </h2>
                <Link
                  to="/admin/plans"
                  className="text-xs font-semibold text-[#477BC4] hover:underline"
                >
                  Manage Plans →
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {[
                  {
                    label: 'Active Memberships',
                    val: mem.activeMemberships,
                    to: '/admin/dashboard/details/active-memberships',
                    tone: 'border-[#BBF7D0] bg-[#ECFDF5]/60 text-[#15803D]',
                  },
                  {
                    label: 'Monthly Plans (1M)',
                    val: mem.monthlyMemberships,
                    to: '/admin/dashboard/details/monthly-plans',
                    tone: 'border-[#E3EAF2] bg-[#FAFBFD] text-[#29384C]',
                  },
                  {
                    label: 'Three-Month Plans (3M)',
                    val: mem.threeMonthMemberships,
                    to: '/admin/dashboard/details/three-month-plans',
                    tone: 'border-[#E3EAF2] bg-[#FAFBFD] text-[#29384C]',
                  },
                  {
                    label: 'Six-Month Plans (6M)',
                    val: mem.sixMonthMemberships,
                    to: '/admin/dashboard/details/six-month-plans',
                    tone: 'border-[#E3EAF2] bg-[#FAFBFD] text-[#29384C]',
                  },
                  {
                    label: 'Custom Memberships',
                    val: mem.customMemberships,
                    to: '/admin/dashboard/details/custom-memberships',
                    tone: 'border-[#E3EAF2] bg-[#FAFBFD] text-[#29384C]',
                  },
                  {
                    label: 'Expiring Today',
                    val: mem.expiringToday,
                    to: '/admin/dashboard/details/expiring-today',
                    tone: 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]',
                  },
                  {
                    label: 'Expiring Within 3 Days',
                    val: mem.expiringWithin3Days,
                    to: '/admin/dashboard/details/expiring-3-days',
                    tone: 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]',
                  },
                  {
                    label: 'Expiring Within 7 Days',
                    val: mem.expiringWithin7Days,
                    to: '/admin/dashboard/details/expiring-7-days',
                    tone: 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]',
                  },
                  {
                    label: 'Expired Memberships',
                    val: mem.expiredMemberships,
                    to: '/admin/dashboard/details/expired-memberships',
                    tone: 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]',
                  },
                  {
                    label: 'Pending Renewals',
                    val: mem.pendingRenewalRequests,
                    to: '/admin/dashboard/details/pending-renewals',
                    tone: 'border-[#DDD6FE] bg-[#F1EDFA] text-[#5B4BB7]',
                  },
                  {
                    label: 'Completed Renewals',
                    val: mem.completedRenewals,
                    to: '/admin/dashboard/details/completed-renewals',
                    tone: 'border-[#BBF7D0] bg-[#ECFDF5]/60 text-[#15803D]',
                  },
                ].map((m) => (
                  <Link
                    key={m.label}
                    to={m.to}
                    className={cn(
                      'rounded-xl border p-3.5 transition-colors hover:border-[#477BC4]',
                      m.tone,
                    )}
                  >
                    <p className="text-[11px] font-medium opacity-85">
                      {m.label}
                    </p>
                    <p className="tabular-nums-jakarta mt-1 text-lg font-bold">
                      {m.val}
                    </p>
                  </Link>
                ))}
              </div>
            </section>

            {/* 6. Reports & Analytics Charts (Real PostgreSQL Data) */}
            <section aria-label="Reports and Analytics" className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#29384C]">
                  Reports &amp; Analytics
                </h2>
                <Link
                  to="/admin/reports"
                  className="text-xs font-semibold text-[#477BC4] hover:underline"
                >
                  Export Detailed Reports →
                </Link>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <MiniBarChart
                  title="Monthly Revenue (Last 6 Months)"
                  items={an.monthlyRevenue.map((r) => ({
                    label: r.month,
                    value: r.revenueInr,
                    to: `/admin/dashboard/details/monthly-revenue${r.monthKey ? `?month=${encodeURIComponent(r.monthKey)}` : ''}`,
                  }))}
                  barColor="bg-[#477BC4]"
                  valuePrefix="₹"
                />
                <MiniBarChart
                  title="Monthly Student Registrations"
                  items={an.monthlyRegistrations.map((r) => ({
                    label: r.month,
                    value: r.count,
                    to: `/admin/dashboard/details/monthly-registrations${r.monthKey ? `?month=${encodeURIComponent(r.monthKey)}` : ''}`,
                  }))}
                  barColor="bg-[#059669]"
                />
                <MiniBarChart
                  title="Monthly Booking Trends"
                  items={an.monthlyBookings.map((r) => ({
                    label: r.month,
                    value: r.count,
                    to: `/admin/dashboard/details/monthly-bookings${r.monthKey ? `?month=${encodeURIComponent(r.monthKey)}` : ''}`,
                  }))}
                  barColor="bg-[#5B4BB7]"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {/* Male vs Female Distribution */}
                <div className="rounded-[18px] border border-[#E3EAF2] bg-[#FFFFFF] p-4 shadow-xs">
                  <h3 className="text-xs font-bold text-[#29384C]">
                    Male &amp; Female Student Distribution
                  </h3>
                  <div className="mt-4 flex items-center gap-4">
                    <GenderDonutChart
                      boys={s.registeredBoys}
                      girls={s.registeredGirls}
                      other={s.registeredOtherGender}
                    />
                    <div className="flex-1 space-y-1.5 text-xs">
                      <Link
                        to="/admin/dashboard/details/male-students"
                        className="flex items-center justify-between rounded-lg px-2 py-1 hover:bg-[#F4F8FF]"
                      >
                        <span className="flex items-center gap-2 text-[#64748B]">
                          <span className="h-2.5 w-2.5 rounded-full bg-[#477BC4]" />
                          Male
                        </span>
                        <span className="tabular-nums-jakarta font-bold text-[#29384C]">
                          {s.registeredBoys}
                        </span>
                      </Link>
                      <Link
                        to="/admin/dashboard/details/female-students"
                        className="flex items-center justify-between rounded-lg px-2 py-1 hover:bg-[#F4F8FF]"
                      >
                        <span className="flex items-center gap-2 text-[#64748B]">
                          <span className="h-2.5 w-2.5 rounded-full bg-[#D96B8A]" />
                          Female
                        </span>
                        <span className="tabular-nums-jakarta font-bold text-[#29384C]">
                          {s.registeredGirls}
                        </span>
                      </Link>
                      <Link
                        to="/admin/dashboard/details/other-gender-students"
                        className="flex items-center justify-between rounded-lg px-2 py-1 hover:bg-[#F4F8FF]"
                      >
                        <span className="flex items-center gap-2 text-[#64748B]">
                          <span className="h-2.5 w-2.5 rounded-full bg-[#94A3B8]" />
                          Other / Not Specified
                        </span>
                        <span className="tabular-nums-jakarta font-bold text-[#29384C]">
                          {s.registeredOtherGender}
                        </span>
                      </Link>
                    </div>
                  </div>
                </div>

                {/* Cash vs UPI Payments */}
                <div className="rounded-[18px] border border-[#E3EAF2] bg-[#FFFFFF] p-4 shadow-xs">
                  <h3 className="text-xs font-bold text-[#29384C]">
                    Cash vs UPI Payments (Selected Range)
                  </h3>
                  {(() => {
                    const total = an.cashVsUpi.cashInr + an.cashVsUpi.upiInr;
                    const cashPct =
                      total > 0
                        ? Math.round((an.cashVsUpi.cashInr / total) * 100)
                        : 0;
                    const upiPct = total > 0 ? 100 - cashPct : 0;
                    return (
                      <div className="mt-4 space-y-3 text-xs">
                        <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                          {cashPct > 0 ? (
                            <div
                              className="h-full bg-[#059669]"
                              style={{ width: `${cashPct}%` }}
                            />
                          ) : null}
                          {upiPct > 0 ? (
                            <div
                              className="h-full bg-[#477BC4]"
                              style={{ width: `${upiPct}%` }}
                            />
                          ) : null}
                        </div>
                        <div className="space-y-1">
                          <Link
                            to={`/admin/dashboard/details/cash-payments?${rangeQuery}`}
                            className="flex justify-between rounded-lg px-2 py-1 hover:bg-[#F4F8FF]"
                          >
                            <span className="text-[#64748B]">
                              Cash ({an.cashVsUpi.cashCount} txns)
                            </span>
                            <span className="tabular-nums-jakarta font-bold text-[#059669]">
                              ₹{an.cashVsUpi.cashInr.toLocaleString('en-IN')} (
                              {cashPct}%)
                            </span>
                          </Link>
                          <Link
                            to={`/admin/dashboard/details/upi-payments?${rangeQuery}`}
                            className="flex justify-between rounded-lg px-2 py-1 hover:bg-[#F4F8FF]"
                          >
                            <span className="text-[#64748B]">
                              UPI ({an.cashVsUpi.upiCount} txns)
                            </span>
                            <span className="tabular-nums-jakarta font-bold text-[#477BC4]">
                              ₹{an.cashVsUpi.upiInr.toLocaleString('en-IN')} (
                              {upiPct}%)
                            </span>
                          </Link>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Membership Plan Distribution */}
                <div className="rounded-[18px] border border-[#E3EAF2] bg-[#FFFFFF] p-4 shadow-xs">
                  <h3 className="text-xs font-bold text-[#29384C]">
                    Active Membership Plan Distribution
                  </h3>
                  {an.planDistribution.length === 0 ? (
                    <p className="mt-6 text-center text-xs text-[#94A3B8]">
                      No active memberships yet.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2.5 text-xs">
                      {an.planDistribution.map((plan) => {
                        const pct =
                          s.activeMemberships > 0
                            ? Math.round(
                                (plan.count / s.activeMemberships) * 100,
                              )
                            : 0;
                        return (
                          <Link
                            key={plan.name}
                            to={`/admin/dashboard/details/plan-distribution?planName=${encodeURIComponent(plan.name)}`}
                            className="block rounded-lg p-1 transition-colors hover:bg-[#F4F8FF]"
                          >
                            <div className="flex justify-between font-medium">
                              <span className="truncate text-[#29384C]">
                                {plan.name}
                              </span>
                              <span className="tabular-nums-jakarta text-[#477BC4]">
                                {plan.count} ({pct}%)
                              </span>
                            </div>
                            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                              <div
                                className="h-full rounded-full bg-[#477BC4]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Hall-Wise Occupancy Comparison */}
              <div className="rounded-[18px] border border-[#E3EAF2] bg-[#FFFFFF] p-5 shadow-xs">
                <h3 className="text-xs font-bold text-[#29384C]">
                  Hall-Wise Occupancy Comparison ({s.totalSeats} Total Cabins)
                </h3>
                <div className="mt-4 space-y-3">
                  {data.halls.map((h) => {
                    const total = Math.max(1, h.totalCabins);
                    const availPct = (h.availableCabins / total) * 100;
                    const confPct = (h.confirmedBookedCabins / total) * 100;
                    const tempPct = (h.tempReservedCabins / total) * 100;
                    const blockPct = (h.blockedCabins / total) * 100;
                    return (
                      <Link
                        key={h.id}
                        to={`/admin/halls?hallId=${h.id}`}
                        className="block rounded-xl p-2 transition-colors hover:bg-[#F4F8FF]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#29384C]">
                            {h.code} — {h.name}
                          </span>
                          <span className="tabular-nums-jakarta text-[11px] text-[#64748B]">
                            {h.confirmedBookedCabins}/{h.totalCabins} allocated (
                            {h.occupancyPct}%)
                          </span>
                        </div>
                        <div className="mt-1.5 flex h-3 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                          <div
                            className="bg-[#EDA4A4]"
                            style={{ width: `${confPct}%` }}
                            title={`Confirmed: ${h.confirmedBookedCabins}`}
                          />
                          <div
                            className="bg-[#F5B971]"
                            style={{ width: `${tempPct}%` }}
                            title={`Reserved: ${h.tempReservedCabins}`}
                          />
                          <div
                            className="bg-[#86CFA3]"
                            style={{ width: `${availPct}%` }}
                            title={`Available: ${h.availableCabins}`}
                          />
                          <div
                            className="bg-[#CBD5E1]"
                            style={{ width: `${blockPct}%` }}
                            title={`Blocked: ${h.blockedCabins}`}
                          />
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </section>
          </>
        )}
      </div>

      {/* Interactive Hall Layout & Cabin Student Detail Modal */}
      <AnimatePresence>
        {modalHall ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-hall-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setModalHall(null)}
              className="fixed inset-0 bg-[#29384C]/35 backdrop-blur-[2px]"
            />

            <motion.div
              initial={
                prefersReducedMotion
                  ? { opacity: 1 }
                  : { opacity: 0, scale: 0.98, y: 8 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.98, y: 8 }
              }
              transition={{ duration: 0.18 }}
              className="relative z-10 flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-[22px] border border-[#E3EAF2] bg-[#FFFFFF] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#E3EAF2] bg-[#F4F8FF]/70 px-5 py-4">
                <div>
                  <h3
                    id="admin-hall-modal-title"
                    className="text-base font-bold text-[#29384C]"
                  >
                    {modalHall.code} — {modalHall.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    Click any allocated cabin to inspect the student&apos;s
                    booking and membership details.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalHall(null)}
                  aria-label="Close hall layout"
                  className="cursor-pointer rounded-xl border border-[#E3EAF2] bg-white p-2 text-[#64748B] hover:bg-[#F4F8FF] hover:text-[#29384C]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 overflow-y-auto p-5 lg:grid-cols-12">
                <div className="lg:col-span-8">
                  {hallSeatsLoading ? (
                    <div className="flex items-center justify-center py-16 text-xs text-[#64748B]">
                      <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#477BC4]" />
                      Loading hall floor plan...
                    </div>
                  ) : hallSeatsData ? (
                    <HallFloorPlan
                      hallCode={hallSeatsData.hall.code}
                      seats={hallSeatsData.seats}
                      selectedSeatId={selectedCabin?.id}
                      allowSelectingUnavailable
                      onSelectSeat={(seat) => {
                        const full =
                          hallSeatsData.seats.find((s) => s.id === seat.id) ??
                          null;
                        setSelectedCabin(full);
                      }}
                      aisleAfterCols={
                        hallSeatsData.hall.seatLayout?.aisleAfterCols
                      }
                      entranceLabel={
                        hallSeatsData.hall.seatLayout?.entranceLabel
                      }
                    />
                  ) : null}
                </div>

                <div className="rounded-2xl border border-[#E3EAF2] bg-[#FAFBFD] p-4 lg:col-span-4">
                  {!selectedCabin ? (
                    <p className="py-8 text-center text-xs text-[#64748B]">
                      Select any cabin on the floor plan to view its allocation
                      status and student details.
                    </p>
                  ) : (
                    <div className="space-y-3 text-xs">
                      <div className="border-b border-[#E3EAF2] pb-2.5">
                        <p className="text-[11px] font-semibold text-[#477BC4]">
                          Cabin {selectedCabin.seatNumber} • Row{' '}
                          {selectedCabin.rowIndex}
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-[#29384C]">
                          {selectedCabin.availabilityStatus.replace(/_/g, ' ')}
                        </p>
                      </div>

                      {selectedCabin.occupant ? (
                        <>
                          <dl className="space-y-2">
                            <div>
                              <dt className="text-[#64748B]">Student Name</dt>
                              <dd className="font-bold text-[#29384C]">
                                {selectedCabin.occupant.studentName}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-[#64748B]">Student ID</dt>
                              <dd className="font-semibold text-[#477BC4]">
                                {selectedCabin.occupant.studentRegId || '—'}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-[#64748B]">Booking ID</dt>
                              <dd className="font-semibold text-[#29384C]">
                                {selectedCabin.occupant.bookingCode}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-[#64748B]">Plan</dt>
                              <dd className="font-semibold text-[#29384C]">
                                {selectedCabin.occupant.planName}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-[#64748B]">Period</dt>
                              <dd className="font-semibold text-[#29384C]">
                                {formatIstDate(selectedCabin.occupant.startDate)}{' '}
                                – {formatIstDate(selectedCabin.occupant.endDate)}
                              </dd>
                            </div>
                          </dl>

                          <div className="flex flex-col gap-2 pt-2">
                            <Link
                              to={`/admin/students/${selectedCabin.occupant.studentUserId}`}
                              className="inline-flex items-center justify-center rounded-xl bg-[#477BC4] px-3 py-2 font-semibold text-white hover:bg-[#3666AB]"
                            >
                              View Student Profile
                            </Link>
                            <Link
                              to={`/admin/bookings/${selectedCabin.occupant.bookingId}`}
                              className="inline-flex items-center justify-center rounded-xl border border-[#D4E2F4] bg-white px-3 py-2 font-semibold text-[#477BC4] hover:bg-[#F4F8FF]"
                            >
                              View Booking Details
                            </Link>
                          </div>
                        </>
                      ) : (
                        <p className="text-[#64748B]">
                          No active student allocation on this cabin.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </DashboardLayout>
  );
}
