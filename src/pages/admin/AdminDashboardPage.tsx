import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Armchair,
  ArrowRight,
  Award,
  BadgeCheck,
  BarChart3,
  Bell,
  Building2,
  CalendarCheck,
  CalendarPlus,
  CheckCircle2,
  Clock,
  CreditCard,
  LayoutDashboard,
  Lock,
  Settings,
  ShieldCheck,
  UserCheck,
  UserCog,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { AnimatedCounter } from '../../components/MotionPrimitives';
import { useNotifications } from '../../context/NotificationContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import type { DashboardNavItem } from '../../layouts/DashboardLayout';
import { apiFetch } from '../../services/apiClient';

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
  { to: '/admin/payment-settings', label: 'Payment Settings', icon: Settings },
  { to: '/admin/reports', label: 'Reports & Analytics', icon: BarChart3 },
  { to: '/admin/admins', label: 'Admin Management', icon: UserCog },
  { to: '/admin/notifications', label: 'Notifications', icon: Bell },
  { to: '/admin/profile', label: 'Admin Profile', icon: ShieldCheck },
];

interface HallOccupancyItem {
  id: string;
  code: string;
  name: string;
  genderEligibility: 'BOYS_AND_GIRLS' | 'BOYS_ONLY' | 'GIRLS_ONLY';
  totalCabins: number;
  availableCabins: number;
  confirmedBookedCabins: number;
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
    completedProfiles: number;
    incompleteProfiles: number;
    newRegistrationsThisMonth: number;
    registeredBoys: number;
    registeredGirls: number;
    registeredOtherGender: number;
    boysWithActiveMemberships: number;
    girlsWithActiveMemberships: number;
    boysWithoutActiveBookings: number;
    girlsWithoutActiveBookings: number;
    totalHalls: number;
    totalSeats: number;
    availableSeats: number;
    confirmedOccupiedSeats: number;
    tempReservedSeats: number;
    maintenanceSeats: number;
    overallOccupancyPct: number;
    activeMemberships: number;
    upcomingMemberships: number;
    expiringMemberships: number;
    expiredMemberships: number;
    pendingVerifications: number;
    confirmedBookings: number;
    cancelledBookings: number;
  };
  halls: HallOccupancyItem[];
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
  const radius = 42;
  const circumference = 2 * Math.PI * radius;

  if (total === 0) {
    return (
      <div className="flex h-36 w-36 items-center justify-center rounded-full border border-dashed border-[#CBD5E1] text-[11px] text-[#94A3B8]">
        No students
      </div>
    );
  }

  const boysLen = (boys / total) * circumference;
  const girlsLen = (girls / total) * circumference;
  const otherLen = (other / total) * circumference;

  return (
    <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
      <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
        <circle
          cx="55"
          cy="55"
          r={radius}
          fill="none"
          stroke="#F1F5F9"
          strokeWidth="14"
        />
        {boys > 0 ? (
          <circle
            cx="55"
            cy="55"
            r={radius}
            fill="none"
            stroke="#477BC4"
            strokeWidth="14"
            strokeDasharray={`${boysLen} ${circumference}`}
            strokeDashoffset={0}
          />
        ) : null}
        {girls > 0 ? (
          <circle
            cx="55"
            cy="55"
            r={radius}
            fill="none"
            stroke="#D96B8A"
            strokeWidth="14"
            strokeDasharray={`${girlsLen} ${circumference}`}
            strokeDashoffset={-boysLen}
          />
        ) : null}
        {other > 0 ? (
          <circle
            cx="55"
            cy="55"
            r={radius}
            fill="none"
            stroke="#94A3B8"
            strokeWidth="14"
            strokeDasharray={`${otherLen} ${circumference}`}
            strokeDashoffset={-(boysLen + girlsLen)}
          />
        ) : null}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="tabular-nums-jakarta text-xl font-bold text-[#29384C]">
          {total}
        </span>
        <span className="text-[10px] font-medium text-[#64748B]">Students</span>
      </div>
    </div>
  );
}

export default function AdminDashboardPage() {
  const { notifications } = useNotifications();
  const [data, setData] = useState<OpsStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchStats = useCallback(async () => {
    try {
      const res = await apiFetch<OpsStatsResponse>('/api/admin/ops/stats');
      setData(res);
      setError('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load dashboard statistics.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchStats();
    const timer = window.setInterval(() => {
      void fetchStats();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [fetchStats]);

  // Auto-refresh whenever a real-time SSE notification arrives
  const latestNotifId = notifications[0]?.id;
  useEffect(() => {
    if (latestNotifId) {
      void fetchStats();
    }
  }, [latestNotifId, fetchStats]);

  const s = data?.stats;

  return (
    <DashboardLayout title="Admin Dashboard" navItems={ADMIN_NAV_ITEMS}>
      <div className="space-y-6">
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {loading || !s ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-[18px] border border-[#E3EAF2] bg-[#FFFFFF]"
              />
            ))}
          </div>
        ) : (
          <>
            {/* 1. Overall Library Statistics */}
            <section aria-label="Overall Library Statistics" className="space-y-3">
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
                {[
                  {
                    label: 'Total Registered Students',
                    value: s.totalStudents,
                    icon: Users,
                    tone: 'bg-[#E4EDFA] text-[#477BC4]',
                  },
                  {
                    label: 'Completed Student Profiles',
                    value: s.completedProfiles,
                    icon: CheckCircle2,
                    tone: 'bg-[#ECFDF5] text-[#059669]',
                  },
                  {
                    label: 'Incomplete Student Profiles',
                    value: s.incompleteProfiles,
                    icon: Clock,
                    tone: 'bg-[#FEF3C7] text-[#B45309]',
                  },
                  {
                    label: 'New Registrations This Month',
                    value: s.newRegistrationsThisMonth,
                    icon: CalendarPlus,
                    tone: 'bg-[#F1EDFA] text-[#5B4BB7]',
                  },
                ].map((card) => {
                  const Icon = card.icon;
                  return (
                    <div
                      key={card.label}
                      className="rounded-[18px] border border-[#E3EAF2] bg-[#FFFFFF] p-4 shadow-[0_6px_18px_rgba(41,56,76,0.03)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.tone}`}
                        >
                          <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                        </span>
                        <span className="tabular-nums-jakarta text-2xl font-bold text-[#29384C]">
                          <AnimatedCounter target={card.value} />
                        </span>
                      </div>
                      <p className="mt-2.5 text-xs font-medium text-[#64748B]">
                        {card.label}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
                <div className="rounded-[18px] border border-[#E3EAF2] bg-[#FFFFFF] p-4 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <Building2 className="h-4 w-4 text-[#477BC4]" />
                    <span className="tabular-nums-jakarta text-xl font-bold text-[#29384C]">
                      <AnimatedCounter target={s.totalSeats} />
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] font-medium text-[#64748B]">
                    Total Library Capacity
                  </p>
                </div>

                <div className="rounded-[18px] border border-[#86CFA3]/60 bg-[#F2FBF6] p-4 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <Armchair className="h-4 w-4 text-[#1B5E3A]" />
                    <span className="tabular-nums-jakarta text-xl font-bold text-[#1B5E3A]">
                      <AnimatedCounter target={s.availableSeats} />
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] font-medium text-[#1B5E3A]">
                    Available Cabins
                  </p>
                </div>

                <div className="rounded-[18px] border border-[#F2A2AA]/60 bg-[#FFF1F2] p-4 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <UserCheck className="h-4 w-4 text-[#9F1239]" />
                    <span className="tabular-nums-jakarta text-xl font-bold text-[#9F1239]">
                      <AnimatedCounter target={s.confirmedOccupiedSeats} />
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] font-medium text-[#9F1239]">
                    Confirmed Occupied Cabins
                  </p>
                </div>

                <div className="rounded-[18px] border border-[#F5B971]/60 bg-[#FFF7ED] p-4 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <Clock className="h-4 w-4 text-[#9A4A0E]" />
                    <span className="tabular-nums-jakarta text-xl font-bold text-[#9A4A0E]">
                      <AnimatedCounter target={s.tempReservedSeats} />
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] font-medium text-[#9A4A0E]">
                    Temporarily Reserved
                  </p>
                </div>

                <div className="rounded-[18px] border border-[#E3EAF2] bg-[#F8FAFC] p-4 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <Lock className="h-4 w-4 text-[#64748B]" />
                    <span className="tabular-nums-jakarta text-xl font-bold text-[#475569]">
                      <AnimatedCounter target={s.maintenanceSeats} />
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] font-medium text-[#64748B]">
                    Blocked / Unavailable
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
                <div className="rounded-[18px] border border-[#E3EAF2] bg-[#FFFFFF] p-4">
                  <p className="text-[11px] font-medium text-[#64748B]">
                    Overall Occupancy
                  </p>
                  <p className="tabular-nums-jakarta mt-1 text-2xl font-bold text-[#477BC4]">
                    {s.overallOccupancyPct}%
                  </p>
                </div>
                <div className="rounded-[18px] border border-[#E3EAF2] bg-[#FFFFFF] p-4">
                  <p className="text-[11px] font-medium text-[#64748B]">
                    Active Memberships
                  </p>
                  <p className="tabular-nums-jakarta mt-1 text-2xl font-bold text-[#29384C]">
                    <AnimatedCounter target={s.activeMemberships} />
                  </p>
                </div>
                <div className="rounded-[18px] border border-[#E3EAF2] bg-[#FFFFFF] p-4">
                  <p className="text-[11px] font-medium text-[#64748B]">
                    Expiring Within 7 Days
                  </p>
                  <p className="tabular-nums-jakarta mt-1 text-2xl font-bold text-[#D97706]">
                    <AnimatedCounter target={s.expiringMemberships} />
                  </p>
                </div>
                <Link
                  to="/admin/payments"
                  className="rounded-[18px] border border-[#E3EAF2] bg-[#F4F8FF]/80 p-4 transition-colors hover:border-[#477BC4]"
                >
                  <p className="text-[11px] font-semibold text-[#477BC4]">
                    Pending Payment Verifications
                  </p>
                  <p className="tabular-nums-jakarta mt-1 text-2xl font-bold text-[#29384C]">
                    <AnimatedCounter target={s.pendingVerifications} />
                  </p>
                </Link>
              </div>
            </section>

            {/* 2. Hall-wise Occupancy Overview (3 Side-by-Side Cards on Desktop) */}
            <section aria-label="Hall-wise Occupancy Overview" className="space-y-3">
              <h2 className="text-sm font-bold text-[#29384C]">
                Hall-wise Occupancy Overview
              </h2>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {data.halls.map((h) => {
                  const badgeLabel =
                    h.genderEligibility === 'BOYS_AND_GIRLS'
                      ? 'Combined • Boys & Girls'
                      : h.genderEligibility === 'BOYS_ONLY'
                        ? 'Boys Only'
                        : 'Girls Only';

                  return (
                    <div
                      key={h.id}
                      className="flex flex-col rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-5 shadow-[0_6px_18px_rgba(41,56,76,0.03)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-bold text-[#477BC4]">
                            {h.code}
                          </span>
                          <h3 className="text-base font-bold text-[#29384C]">
                            {h.name}
                          </h3>
                          <p className="text-[11px] text-[#64748B]">
                            {badgeLabel}
                          </p>
                        </div>
                        <span className="rounded-xl bg-[#F4F8FF] px-2.5 py-1 text-xs font-bold text-[#477BC4]">
                          {h.occupancyPct}% Occupied
                        </span>
                      </div>

                      {/* Occupancy Progress Bar */}
                      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                        <div
                          className="h-full rounded-full bg-[#477BC4] transition-all duration-300"
                          style={{ width: `${h.occupancyPct}%` }}
                        />
                      </div>

                      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                        <div className="flex justify-between">
                          <dt className="text-[#64748B]">Total Cabins</dt>
                          <dd className="font-bold text-[#29384C]">
                            {h.totalCabins}
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-[#1B5E3A]">Available</dt>
                          <dd className="font-bold text-[#1B5E3A]">
                            {h.availableCabins}
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-[#9F1239]">Confirmed</dt>
                          <dd className="font-bold text-[#9F1239]">
                            {h.confirmedBookedCabins}
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-[#9A4A0E]">Temp Reserved</dt>
                          <dd className="font-bold text-[#9A4A0E]">
                            {h.tempReservedCabins}
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-[#64748B]">Blocked</dt>
                          <dd className="font-bold text-[#64748B]">
                            {h.blockedCabins}
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-[#64748B]">Remaining</dt>
                          <dd className="font-bold text-[#29384C]">
                            {h.remainingCapacity}
                          </dd>
                        </div>
                      </dl>

                      {/* Active Bookings Gender Breakdown */}
                      <div className="mt-4 rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] px-3 py-2.5 text-[11px]">
                        <p className="font-semibold text-[#29384C]">
                          Active Confirmed Bookings by Gender
                        </p>
                        <div className="mt-1 flex flex-wrap gap-3 text-[#64748B]">
                          {h.genderEligibility !== 'GIRLS_ONLY' ? (
                            <span>
                              Boys:{' '}
                              <strong className="text-[#477BC4]">
                                {h.boysActiveBookings}
                              </strong>
                            </span>
                          ) : null}
                          {h.genderEligibility !== 'BOYS_ONLY' ? (
                            <span>
                              Girls:{' '}
                              <strong className="text-[#D96B8A]">
                                {h.girlsActiveBookings}
                              </strong>
                            </span>
                          ) : null}
                          {h.otherActiveBookings > 0 ? (
                            <span>
                              Other/Undisclosed:{' '}
                              <strong className="text-[#29384C]">
                                {h.otherActiveBookings}
                              </strong>
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <Link
                        to={`/admin/halls?hallId=${h.id}`}
                        className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#477BC4] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#3A68A9]"
                      >
                        View Hall Layout
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 3. Student Gender Analytics & Hall Capacity Comparison */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Student Gender Overview + Donut Chart */}
              <section
                aria-label="Student Gender Overview"
                className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-5 shadow-xs lg:col-span-6"
              >
                <h2 className="text-sm font-bold text-[#29384C]">
                  Student Gender Analytics
                </h2>
                <p className="mt-0.5 text-[11px] text-[#64748B]">
                  Registered student distribution vs. active memberships and
                  bookings.
                </p>

                <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">
                  <GenderDonutChart
                    boys={s.registeredBoys}
                    girls={s.registeredGirls}
                    other={s.registeredOtherGender}
                  />

                  <div className="w-full flex-1 space-y-2 text-xs">
                    <div className="flex items-center justify-between rounded-lg bg-[#F4F8FF] px-3 py-1.5">
                      <span className="font-medium text-[#29384C]">
                        Total Registered Boys
                      </span>
                      <span className="font-bold text-[#477BC4]">
                        {s.registeredBoys}
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-[#FFF1F2] px-3 py-1.5">
                      <span className="font-medium text-[#29384C]">
                        Total Registered Girls
                      </span>
                      <span className="font-bold text-[#D96B8A]">
                        {s.registeredGirls}
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-[#F8FAFC] px-3 py-1.5">
                      <span className="font-medium text-[#64748B]">
                        Other / Undisclosed Gender
                      </span>
                      <span className="font-bold text-[#475569]">
                        {s.registeredOtherGender}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                      <div className="rounded-lg border border-[#E3EAF2] p-2">
                        <p className="text-[#64748B]">Boys w/ Membership</p>
                        <p className="font-bold text-[#29384C]">
                          {s.boysWithActiveMemberships}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#E3EAF2] p-2">
                        <p className="text-[#64748B]">Girls w/ Membership</p>
                        <p className="font-bold text-[#29384C]">
                          {s.girlsWithActiveMemberships}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#E3EAF2] p-2">
                        <p className="text-[#64748B]">Boys w/o Booking</p>
                        <p className="font-bold text-[#475569]">
                          {s.boysWithoutActiveBookings}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#E3EAF2] p-2">
                        <p className="text-[#64748B]">Girls w/o Booking</p>
                        <p className="font-bold text-[#475569]">
                          {s.girlsWithoutActiveBookings}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* Hall Capacity Comparison (Horizontal Stacked Bar Chart) */}
              <section
                aria-label="Hall Capacity Comparison"
                className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-5 shadow-xs lg:col-span-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#29384C]">
                      Hall Capacity Comparison
                    </h2>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">
                      Total: {s.totalSeats} Cabins across {s.totalHalls} Halls
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2.5 text-[10px] font-medium text-[#64748B]">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-xs bg-[#86CFA3]" />
                      Available
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-xs bg-[#F2A2AA]" />
                      Confirmed
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-xs bg-[#F5B971]" />
                      Reserved
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-xs bg-[#D1D5DB]" />
                      Blocked
                    </span>
                  </div>
                </div>

                <div className="mt-5 space-y-5">
                  {data.halls.map((h) => {
                    const tot = h.totalCabins || 1;
                    const availPct = (h.availableCabins / tot) * 100;
                    const confPct = (h.confirmedBookedCabins / tot) * 100;
                    const tempPct = (h.tempReservedCabins / tot) * 100;
                    const blockPct = (h.blockedCabins / tot) * 100;

                    return (
                      <div key={h.id} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#29384C]">
                            {h.name}{' '}
                            <span className="font-normal text-[#64748B]">
                              ({h.totalCabins})
                            </span>
                          </span>
                          <span className="font-bold text-[#477BC4]">
                            {h.occupancyPct}% occupied
                          </span>
                        </div>

                        <div className="flex h-5 w-full overflow-hidden rounded-lg border border-[#E3EAF2] bg-[#F8FAFC]">
                          {h.confirmedBookedCabins > 0 ? (
                            <div
                              style={{ width: `${confPct}%` }}
                              title={`Confirmed: ${h.confirmedBookedCabins}`}
                              className="h-full bg-[#F2A2AA] transition-all duration-300"
                            />
                          ) : null}
                          {h.tempReservedCabins > 0 ? (
                            <div
                              style={{ width: `${tempPct}%` }}
                              title={`Reserved: ${h.tempReservedCabins}`}
                              className="h-full bg-[#F5B971] transition-all duration-300"
                            />
                          ) : null}
                          {h.blockedCabins > 0 ? (
                            <div
                              style={{ width: `${blockPct}%` }}
                              title={`Blocked: ${h.blockedCabins}`}
                              className="h-full bg-[#D1D5DB] transition-all duration-300"
                            />
                          ) : null}
                          {h.availableCabins > 0 ? (
                            <div
                              style={{ width: `${availPct}%` }}
                              title={`Available: ${h.availableCabins}`}
                              className="h-full bg-[#86CFA3] transition-all duration-300"
                            />
                          ) : null}
                        </div>

                        <div className="flex flex-wrap gap-3 text-[10px] text-[#64748B]">
                          <span>Available: {h.availableCabins}</span>
                          <span>Confirmed: {h.confirmedBookedCabins}</span>
                          <span>Reserved: {h.tempReservedCabins}</span>
                          <span>Blocked: {h.blockedCabins}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
