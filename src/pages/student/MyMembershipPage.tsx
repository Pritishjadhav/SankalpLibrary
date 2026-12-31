import { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  MembershipCountdownCard,
  type CountdownMembershipData,
} from '../../components/MembershipCountdownCard';
import type { CancellationRequestItem } from '../../components/MyAllocatedSeatCard';
import {
  RequestCancellationModal,
  type CancellationTarget,
} from '../../components/RequestCancellationModal';
import { useNotifications } from '../../context/NotificationContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { apiFetch } from '../../services/apiClient';
import { STUDENT_NAV_ITEMS } from './StudentDashboardPage';

interface MembershipWithBooking extends CountdownMembershipData {
  booking?: {
    id: string;
    bookingCode: string;
    bookingStatus: string;
    cancellationRequests?: CancellationRequestItem[];
  };
}

export default function MyMembershipPage() {
  const { notifications } = useNotifications();
  const [activeMembership, setActiveMembership] =
    useState<MembershipWithBooking | null>(null);
  const [memberships, setMemberships] = useState<MembershipWithBooking[]>([]);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [loading, setLoading] = useState(true);
  const [cancelTarget, setCancelTarget] = useState<CancellationTarget | null>(
    null,
  );
  const [cancelBanner, setCancelBanner] = useState('');

  const loadMembership = useCallback(async () => {
    try {
      const res = await apiFetch<{
        success: boolean;
        serverNow: string;
        activeMembership?: MembershipWithBooking | null;
        memberships: MembershipWithBooking[];
      }>('/api/booking/my-membership', { cache: 'no-store' });
      if (res.serverNow) {
        setServerOffsetMs(new Date(res.serverNow).getTime() - Date.now());
      }
      const list = res.memberships ?? [];
      const resolvedActive =
        res.activeMembership !== undefined
          ? res.activeMembership
          : (list.find(
              (m) =>
                ['ACTIVE', 'EXPIRING_SOON', 'UPCOMING'].includes(m.status) &&
                !['CANCELLED', 'EXPIRED', 'REJECTED'].includes(m.computedStatus) &&
                m.booking?.bookingStatus === 'CONFIRMED',
            ) ?? null);
      setActiveMembership(resolvedActive);
      setMemberships(list);
    } finally {
      setLoading(false);
    }
  }, []);

  const latestNotifId = notifications[0]?.id;
  useEffect(() => {
    void loadMembership();
  }, [loadMembership, latestNotifId]);

  const primary = activeMembership;
  const history = memberships.filter((m) => m.id !== primary?.id);
  const latestCancelReq =
    primary?.booking?.cancellationRequests?.[0] ?? null;
  const isConfirmedActive =
    primary &&
    ['ACTIVE', 'EXPIRING_SOON'].includes(primary.status) &&
    primary.booking?.bookingStatus === 'CONFIRMED';
  const hasPendingCancel = latestCancelReq?.status === 'PENDING';

  const hallNumMatch = primary ? /\d+/.exec(primary.hall.code) : null;
  const hallNumber = hallNumMatch
    ? `Hall No. ${Number(hallNumMatch[0])}`
    : (primary?.hall.code ?? '');

  return (
    <DashboardLayout title="My Membership" navItems={STUDENT_NAV_ITEMS}>
      <div className="space-y-6">
        {cancelBanner ? (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] px-4 py-3 text-xs font-medium text-[#15803D]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{cancelBanner}</span>
          </div>
        ) : null}

        {loading ? (
          <div className="flex items-center justify-center py-16 text-sm text-[#64748B]">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#477BC4]" />
            Loading membership details...
          </div>
        ) : (
          <>
            {!primary ? (
              <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-10 text-center shadow-xs">
                <Award className="mx-auto h-10 w-10 text-[#94A3B8]" />
                <h2 className="mt-3 text-base font-bold text-[#29384C]">
                  No Active Membership
                </h2>
                <p className="mt-1 text-xs text-[#64748B]">
                  You currently do not have an active seat booking. Book a seat
                  to start your membership.
                </p>
                <Link
                  to="/student/book-seat"
                  className="mt-4 inline-flex items-center rounded-xl bg-[#477BC4] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#3A68A9]"
                >
                  Book a Seat
                </Link>
              </div>
            ) : (
              <>
                <MembershipCountdownCard
                  membership={primary}
                  serverOffsetMs={serverOffsetMs}
                />

                {isConfirmedActive ? (
                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-5 shadow-xs">
                    <div className="space-y-1 text-xs">
                      <p className="font-bold text-[#29384C]">
                        Seat Booking Cancellation
                      </p>
                      {latestCancelReq ? (
                        <p
                          className={
                            latestCancelReq.status === 'PENDING'
                              ? 'font-medium text-[#B45309]'
                              : latestCancelReq.status === 'REJECTED'
                                ? 'font-medium text-[#B91C1C]'
                                : 'font-medium text-[#15803D]'
                          }
                        >
                          {latestCancelReq.status === 'PENDING'
                            ? `Cancellation Pending (${latestCancelReq.requestCode}) — Your membership and cabin remain active until Admin review.`
                            : latestCancelReq.status === 'REJECTED'
                              ? `Cancellation Rejected — Reason: ${latestCancelReq.adminRemarks || 'Not specified'}`
                              : 'Cancellation Approved'}
                        </p>
                      ) : (
                        <p className="text-[#64748B]">
                          Need to discontinue your study cabin? Submit a
                          cancellation request for Admin approval.
                        </p>
                      )}
                    </div>

                    {!hasPendingCancel && primary.booking ? (
                      <button
                        type="button"
                        onClick={() =>
                          setCancelTarget({
                            bookingId: primary.booking!.id,
                            bookingCode: primary.booking!.bookingCode,
                            hallNumber,
                            hallName: primary.hall.name,
                            cabinNumber: primary.seat.seatNumber,
                            planName: primary.plan.name,
                            startDate: primary.startDate,
                            endDate: primary.endDate,
                          })
                        }
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2 text-xs font-semibold text-[#DC2626] transition-colors hover:bg-[#FEE2E2]"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Request Cancellation</span>
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </>
            )}

            {history.length > 0 ? (
              <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-5 shadow-xs">
                <h3 className="text-sm font-bold text-[#29384C]">
                  Previous Membership History
                </h3>
                <div className="mt-3 space-y-2.5">
                  {history.map((m) => (
                    <div
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] px-4 py-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[#29384C]">
                          {m.plan.name} — {m.hall.name} (Seat{' '}
                          {m.seat.seatNumber})
                        </p>
                        <p className="text-[#64748B]">
                          {m.startDate.slice(0, 10)} → {m.endDate.slice(0, 10)}
                        </p>
                      </div>
                      <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 font-semibold text-[#64748B]">
                        {m.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>

      <RequestCancellationModal
        target={cancelTarget}
        onClose={() => setCancelTarget(null)}
        onSubmitted={(msg) => {
          setCancelBanner(msg);
          void loadMembership();
        }}
      />
    </DashboardLayout>
  );
}
