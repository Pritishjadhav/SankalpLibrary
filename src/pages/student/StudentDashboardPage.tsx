import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Armchair,
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  GraduationCap,
  LayoutDashboard,
  Phone,
  Receipt,
  User,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  MembershipCountdownCard,
  type CountdownMembershipData,
} from '../../components/MembershipCountdownCard';
import {
  MyAllocatedSeatCard,
  pickPrimaryBooking,
  type AllocatedBookingRecord,
} from '../../components/MyAllocatedSeatCard';
import { UserAvatar } from '../../components/UserAvatar';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import type { DashboardNavItem } from '../../layouts/DashboardLayout';
import { apiFetch } from '../../services/apiClient';

export const STUDENT_NAV_ITEMS: DashboardNavItem[] = [
  { to: '/student/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/student/book-seat', label: 'Book a Seat', icon: Armchair },
  { to: '/student/bookings', label: 'My Bookings', icon: CalendarCheck },
  { to: '/student/membership', label: 'My Membership', icon: Award },
  { to: '/student/payments', label: 'Payment History', icon: Receipt },
  { to: '/student/notifications', label: 'Notifications', icon: Bell },
  { to: '/student/profile', label: 'My Profile', icon: User },
];

export default function StudentDashboardPage() {
  const { user } = useAuth();
  const { notifications } = useNotifications();
  const completion = user?.profileSummary?.completionPercentage ?? 0;
  const isComplete = user?.profileSummary?.isComplete ?? false;
  const [membership, setMembership] = useState<CountdownMembershipData | null>(
    null,
  );
  const [allocatedBooking, setAllocatedBooking] =
    useState<AllocatedBookingRecord | null>(null);
  const [seatLoading, setSeatLoading] = useState(true);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);

  const loadDashboardData = useCallback(async () => {
    try {
      const [memRes, bookRes] = await Promise.all([
        apiFetch<{
          success: boolean;
          serverNow: string;
          activeMembership?: CountdownMembershipData | null;
          memberships: CountdownMembershipData[];
        }>('/api/booking/my-membership', { cache: 'no-store' }),
        apiFetch<{
          success: boolean;
          bookings: AllocatedBookingRecord[];
        }>('/api/booking/my', { cache: 'no-store' }),
      ]);

      if (memRes.serverNow) {
        setServerOffsetMs(new Date(memRes.serverNow).getTime() - Date.now());
      }
      const activeMem =
        memRes.activeMembership !== undefined
          ? memRes.activeMembership
          : ((memRes.memberships ?? []).find(
              (m) =>
                ['ACTIVE', 'EXPIRING_SOON', 'UPCOMING'].includes(m.status) &&
                !['CANCELLED', 'EXPIRED', 'REJECTED'].includes(m.computedStatus),
            ) ?? null);
      setMembership(activeMem);
      setAllocatedBooking(pickPrimaryBooking(bookRes.bookings ?? []));
    } catch {
      // ignore transient network errors
    } finally {
      setSeatLoading(false);
    }
  }, []);

  const latestNotifId = notifications[0]?.id;
  useEffect(() => {
    void loadDashboardData();
  }, [loadDashboardData, latestNotifId]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void loadDashboardData();
    }, 30_000);
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void loadDashboardData();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [loadDashboardData]);

  return (
    <DashboardLayout title="Student Dashboard" navItems={STUDENT_NAV_ITEMS}>
      <div className="space-y-6">
        {/* Incomplete Profile Notification */}
        {!isComplete ? (
          <div className="flex flex-col justify-between gap-4 rounded-[18px] border border-[#FDE68A] bg-[#FFFBEB] p-5 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706]"
                aria-hidden="true"
              />
              <div>
                <h2 className="text-sm font-semibold text-[#92400E]">
                  Complete Your Student Profile
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#B45309]">
                  Please complete your personal details, residential address,
                  and academic information so the Sankalp Abhyasika
                  administration can verify your record.
                </p>
              </div>
            </div>
            <Link
              to="/student/profile"
              className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#477BC4] px-4 py-2 text-xs font-semibold text-[#FFFFFF] transition-colors hover:bg-[#3666AB]"
            >
              <span>Complete Profile</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        ) : null}

        {/* 1. Welcome & Student Profile Overview */}
        <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6 shadow-[0_10px_30px_rgba(41,56,76,0.04)]">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div className="flex items-center gap-4">
              <UserAvatar
                src={user?.photoUrl}
                name={user?.fullName}
                shape="circle"
                sizeClass="h-16 w-16 sm:h-20 sm:w-20"
                iconClass="h-8 w-8"
              />

              <div>
                <p className="text-xs font-semibold text-[#477BC4]">
                  Welcome back
                </p>
                <h2 className="mt-0.5 text-xl font-bold text-[#29384C] sm:text-2xl">
                  {user?.fullName}
                </h2>
                <p className="mt-1 text-xs font-medium text-[#64748B]">
                  Student ID:{' '}
                  <span className="font-semibold text-[#29384C]">
                    {user?.studentRegId || 'Pending'}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span
                className={
                  isComplete
                    ? 'inline-flex items-center gap-1.5 rounded-xl bg-[#ECFDF5] px-3 py-1.5 text-xs font-semibold text-[#059669]'
                    : 'inline-flex items-center gap-1.5 rounded-xl bg-[#FEF3C7] px-3 py-1.5 text-xs font-semibold text-[#B45309]'
                }
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isComplete ? 'Profile Complete' : 'Incomplete'}</span>
              </span>

              <Link
                to="/student/profile"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#477BC4] px-4 py-2 text-xs font-semibold text-[#FFFFFF] transition-colors hover:bg-[#3666AB]"
              >
                <span>{isComplete ? 'View Profile' : 'Complete Profile'}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Profile Completion Progress Bar */}
          <div className="mt-6 border-t border-[#E3EAF2] pt-5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-[#29384C]">Profile Completion</span>
              <span className="tabular-nums-jakarta text-[#477BC4]">
                {completion}%
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#E4EDFA]">
              <div
                className="h-full rounded-full bg-[#477BC4] transition-all duration-500"
                style={{ width: `${completion}%` }}
              />
            </div>
          </div>
        </div>

        {/* 2. My Allocated Seat */}
        <MyAllocatedSeatCard
          booking={allocatedBooking}
          membership={membership}
          loading={seatLoading}
          onUpdated={() => void loadDashboardData()}
        />

        {/* 3. Live Membership Expiry Countdown or Empty State */}
        {membership ? (
          <MembershipCountdownCard
            membership={membership}
            serverOffsetMs={serverOffsetMs}
            compact
          />
        ) : !seatLoading ? (
          <section
            aria-labelledby="no-active-membership-heading"
            className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6 shadow-[0_10px_30px_rgba(41,56,76,0.04)]"
          >
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#E3EAF2] bg-[#F4F8FF] text-[#477BC4]">
                  <Award className="h-6 w-6" aria-hidden="true" />
                </span>
                <div>
                  <h2
                    id="no-active-membership-heading"
                    className="text-base font-bold text-[#29384C]"
                  >
                    No Active Membership
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                    You currently do not have an active seat booking. Book a
                    seat to start your membership.
                  </p>
                </div>
              </div>
              <Link
                to="/student/book-seat"
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#477BC4] px-5 py-2.5 text-xs font-semibold text-[#FFFFFF] transition-colors hover:bg-[#3666AB]"
              >
                <span>Book a Seat</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </section>
        ) : null}

        {/* 4. Student Information Summary */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          <div className="rounded-[18px] border border-[#E3EAF2] bg-[#FFFFFF] p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E4EDFA] text-[#477BC4]">
                <BookOpen className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-medium text-[#64748B]">
                  Preparing For
                </p>
                <p className="mt-0.5 text-sm font-semibold text-[#29384C]">
                  {user?.profileSummary?.preparingFor || 'Not specified yet'}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-[18px] border border-[#E3EAF2] bg-[#FFFFFF] p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F8F5EF] text-[#477BC4]">
                <GraduationCap className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-medium text-[#64748B]">
                  Highest Education
                </p>
                <p className="mt-0.5 text-sm font-semibold text-[#29384C]">
                  {user?.profileSummary?.highestEducation ||
                    'Not specified yet'}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-[18px] border border-[#E3EAF2] bg-[#FFFFFF] p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E4EDFA] text-[#477BC4]">
                <Phone className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-medium text-[#64748B]">
                  Mobile Number
                </p>
                <p className="tabular-nums-jakarta mt-0.5 text-sm font-semibold text-[#29384C]">
                  {user?.profileSummary?.mobileNumber || 'Not added yet'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
