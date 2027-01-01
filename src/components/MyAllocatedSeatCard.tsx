import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Armchair,
  ArrowRight,
  Building2,
  Calendar,
  Clock,
  Layers,
  Loader2,
  MapPin,
  RefreshCw,
  X,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../services/apiClient';
import { cn } from '../utils/cn';
import { HallFloorPlan, type FloorPlanSeat } from './HallFloorPlan';
import type { CountdownMembershipData } from './MembershipCountdownCard';
import {
  RequestCancellationModal,
  type CancellationTarget,
} from './RequestCancellationModal';

export interface CancellationRequestItem {
  id: string;
  requestCode: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reason: string;
  requestedAt: string;
  reviewedAt: string | null;
  adminRemarks: string | null;
}

export interface AllocatedBookingRecord {
  id: string;
  bookingCode: string;
  startDate: string;
  endDate: string;
  confirmedAt: string | null;
  bookingStatus: string;
  paymentStatus: string;
  admissionType?: string;
  depositVerificationStatus?: string;
  depositPaise?: number;
  verifiedDepositPaise?: number;
  paidPaise?: number;
  totalPayablePaise?: number;
  cancellationRequests?: CancellationRequestItem[];
  hall: {
    id: string;
    code: string;
    name: string;
    totalCapacity?: number;
    displayOrder?: number;
  };
  seat: {
    id: string;
    seatNumber: string;
    rowIndex?: number;
  };
  timeSlot: {
    id: string;
    name: string;
    startTime: string;
    endTime: string;
  };
  plan: {
    id: string;
    name: string;
  };
}

interface HallSeatsResponse {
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
  seats: FloorPlanSeat[];
}

function getHallNumberLabel(hall: AllocatedBookingRecord['hall']): string {
  const match = /\d+/.exec(hall.code);
  if (match) {
    return `Hall No. ${Number(match[0])}`;
  }
  if (hall.displayOrder) {
    return `Hall No. ${hall.displayOrder}`;
  }
  return hall.code;
}

function formatIstDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

function getDisplayStatus(
  booking: AllocatedBookingRecord,
  membership: CountdownMembershipData | null,
): {
  label: string;
  badgeClass: string;
  mode: 'confirmed' | 'pending' | 'expired' | 'cancelled';
} {
  if (booking.bookingStatus === 'CONFIRMED') {
    if (membership?.status === 'EXPIRED') {
      return {
        label: 'Expired',
        badgeClass: 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]',
        mode: 'expired',
      };
    }
    return {
      label: 'Confirmed',
      badgeClass: 'border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]',
      mode: 'confirmed',
    };
  }
  if (booking.bookingStatus === 'CHECKOUT_HOLD') {
    return {
      label: 'Temporarily Reserved',
      badgeClass: 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]',
      mode: 'pending',
    };
  }
  if (
    booking.bookingStatus === 'PAYMENT_UNDER_REVIEW' ||
    booking.bookingStatus === 'ADDITIONAL_INFO_REQUIRED'
  ) {
    return {
      label: 'Awaiting Payment Verification',
      badgeClass: 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]',
      mode: 'pending',
    };
  }
  if (
    booking.bookingStatus === 'COMPLETED' ||
    membership?.status === 'EXPIRED'
  ) {
    return {
      label: 'Expired',
      badgeClass: 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]',
      mode: 'expired',
    };
  }
  return {
    label: 'Cancelled',
    badgeClass: 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]',
    mode: 'cancelled',
  };
}

export function pickPrimaryBooking(
  bookings: AllocatedBookingRecord[],
): AllocatedBookingRecord | null {
  if (bookings.length === 0) return null;
  const confirmed = bookings.find((b) => b.bookingStatus === 'CONFIRMED');
  if (confirmed) return confirmed;

  const pending = bookings.find((b) =>
    [
      'PAYMENT_UNDER_REVIEW',
      'CHECKOUT_HOLD',
      'ADDITIONAL_INFO_REQUIRED',
    ].includes(b.bookingStatus),
  );
  if (pending) return pending;

  const completed = bookings.find((b) => b.bookingStatus === 'COMPLETED');
  if (completed) return completed;

  return bookings[0];
}

export function MyAllocatedSeatCard({
  booking,
  membership,
  loading,
  onUpdated,
}: {
  booking: AllocatedBookingRecord | null;
  membership: CountdownMembershipData | null;
  loading: boolean;
  onUpdated?: () => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [mapOpen, setMapOpen] = useState(false);
  const [mapLoading, setMapLoading] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [hallSeats, setHallSeats] = useState<HallSeatsResponse | null>(null);
  const [cancelTarget, setCancelTarget] = useState<CancellationTarget | null>(
    null,
  );
  const [cancelBanner, setCancelBanner] = useState('');

  const openSeatLocation = useCallback(async () => {
    if (!booking) return;
    setMapOpen(true);
    setMapLoading(true);
    setMapError(null);
    try {
      const startIso = booking.startDate.slice(0, 10);
      const res = await apiFetch<HallSeatsResponse>(
        `/api/booking/halls/${booking.hall.id}/seats?startDate=${encodeURIComponent(startIso)}&planId=${encodeURIComponent(booking.plan.id)}&timeSlotId=${encodeURIComponent(booking.timeSlot.id)}`,
      );
      setHallSeats(res);
    } catch (err) {
      setMapError(
        err instanceof Error
          ? err.message
          : 'Unable to load study hall floor plan.',
      );
    } finally {
      setMapLoading(false);
    }
  }, [booking]);

  useEffect(() => {
    if (!mapOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMapOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mapOpen]);

  if (loading) {
    return (
      <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6 shadow-[0_10px_30px_rgba(41,56,76,0.04)]">
        <div className="flex items-center gap-2 text-xs font-medium text-[#64748B]">
          <Loader2 className="h-4 w-4 animate-spin text-[#477BC4]" />
          <span>Loading your allocated seat details...</span>
        </div>
      </div>
    );
  }

  // Empty state: no booking or only cancelled booking
  if (!booking || getDisplayStatus(booking, membership).mode === 'cancelled') {
    const isCancelled =
      booking && getDisplayStatus(booking, membership).mode === 'cancelled';

    return (
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        aria-labelledby="allocated-seat-heading"
        className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6 shadow-[0_10px_30px_rgba(41,56,76,0.04)]"
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#E3EAF2] bg-[#F4F8FF] text-[#477BC4]">
              <Armchair className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="allocated-seat-heading"
                  className="text-base font-bold text-[#29384C]"
                >
                  My Allocated Seat
                </h2>
                {isCancelled ? (
                  <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-[11px] font-semibold text-[#64748B]">
                    Cancelled
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-sm text-[#64748B]">
                You have not booked a study cabin yet.
              </p>
            </div>
          </div>

          <Link
            to="/student/book-seat"
            className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#477BC4] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#3666AB]"
          >
            <Armchair className="h-4 w-4" aria-hidden="true" />
            <span>Book a Seat</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </motion.section>
    );
  }

  const statusInfo = getDisplayStatus(booking, membership);
  const hallNumber = getHallNumberLabel(booking.hall);
  const isOfficiallyAllocated = statusInfo.mode === 'confirmed';
  const isExpired = statusInfo.mode === 'expired';
  const isPending = statusInfo.mode === 'pending';
  const latestCancelReq = booking.cancellationRequests?.[0] ?? null;
  const hasPendingCancel = latestCancelReq?.status === 'PENDING';

  return (
    <>
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        aria-labelledby="allocated-seat-heading"
        className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6 shadow-[0_10px_30px_rgba(41,56,76,0.04)]"
      >
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 border-b border-[#E3EAF2] pb-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <span
              className={cn(
                'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border',
                isOfficiallyAllocated
                  ? 'border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]'
                  : isExpired
                    ? 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
                    : 'border-[#FDE68A] bg-[#FFFBEB] text-[#D97706]',
              )}
            >
              <Armchair className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2
                  id="allocated-seat-heading"
                  className="text-base font-bold text-[#29384C] sm:text-lg"
                >
                  {isExpired
                    ? 'Previous Seat Allocation'
                    : isPending
                      ? 'Seat Reservation Status'
                      : 'My Allocated Seat'}
                </h2>
                <span
                  className={cn(
                    'rounded-full border px-3 py-0.5 text-xs font-semibold',
                    statusInfo.badgeClass,
                  )}
                >
                  {statusInfo.label}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#64748B]">
                {isOfficiallyAllocated
                  ? `Booking ID: ${booking.bookingCode} • Officially allocated study cabin`
                  : isExpired
                    ? `Previous Booking: ${booking.bookingCode} • Membership has expired; this cabin is no longer allocated.`
                    : `Booking ID: ${booking.bookingCode} • Cabin will be officially allocated once Admin approves your booking and payment.`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isExpired ? (
              <Link
                to="/student/renew"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#477BC4] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#3666AB]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Renew Membership</span>
              </Link>
            ) : null}

            <button
              type="button"
              onClick={() => void openSeatLocation()}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[#D4E2F4] bg-[#F4F8FF] px-4 py-2 text-xs font-semibold text-[#477BC4] transition-colors hover:bg-[#E4EDFA]"
            >
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              <span>View My Seat Location</span>
            </button>

            {isOfficiallyAllocated && !hasPendingCancel ? (
              <button
                type="button"
                onClick={() =>
                  setCancelTarget({
                    bookingId: booking.id,
                    bookingCode: booking.bookingCode,
                    hallNumber,
                    hallName: booking.hall.name,
                    cabinNumber: booking.seat.seatNumber,
                    planName: booking.plan.name,
                    startDate: membership?.startDate ?? booking.startDate,
                    endDate: membership?.endDate ?? booking.endDate,
                  })
                }
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2 text-xs font-semibold text-[#DC2626] transition-colors hover:bg-[#FEE2E2]"
              >
                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Request Cancellation</span>
              </button>
            ) : null}
          </div>
        </div>

        {cancelBanner ? (
          <div
            role="status"
            className="mt-4 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] px-4 py-3 text-xs font-medium text-[#15803D]"
          >
            {cancelBanner}
          </div>
        ) : null}

        {latestCancelReq && isOfficiallyAllocated ? (
          <div
            className={cn(
              'mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs',
              latestCancelReq.status === 'PENDING'
                ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                : latestCancelReq.status === 'REJECTED'
                  ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
                  : 'border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]',
            )}
          >
            <div>
              <span className="font-bold">
                {latestCancelReq.status === 'PENDING'
                  ? 'Cancellation Pending'
                  : latestCancelReq.status === 'REJECTED'
                    ? 'Cancellation Rejected'
                    : 'Cancellation Approved'}
              </span>
              {latestCancelReq.status === 'PENDING' ? (
                <span>
                  {' '}
                  • Your seat and membership remain active while Admin reviews
                  your request ({latestCancelReq.requestCode}).
                </span>
              ) : latestCancelReq.status === 'REJECTED' ? (
                <span>
                  {' '}
                  • Reason: {latestCancelReq.adminRemarks || 'Not specified'}
                </span>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Refundable Deposit Status (Pending vs Exempted) */}
        {booking.depositVerificationStatus === 'REJECTED' &&
        (booking.depositPaise ?? 0) > 0 &&
        (booking.paidPaise ?? 0) < (booking.totalPayablePaise ?? 0) ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E]">
            <div>
              <p className="font-bold">Refundable Deposit Status: Pending</p>
              <p className="mt-0.5">
                Outstanding Refundable Deposit:{' '}
                <strong>
                  ₹
                  {(
                    Math.max(
                      booking.depositPaise ?? 0,
                      (booking.totalPayablePaise ?? 0) - (booking.paidPaise ?? 0),
                    ) / 100
                  ).toLocaleString('en-IN')}
                </strong>
              </p>
            </div>
            <Link
              to={`/student/bookings?payDeposit=${booking.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#D97706] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B45309]"
            >
              Pay Deposit
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : booking.depositVerificationStatus === 'EXEMPTED' ? (
          <div className="mt-4 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] px-4 py-2.5 text-xs font-medium text-[#15803D]">
            <strong>Refundable Deposit: Not Required.</strong>
          </div>
        ) : booking.depositVerificationStatus === 'VERIFIED' &&
          ((booking.verifiedDepositPaise ?? 0) > 0 ||
            (booking.depositPaise ?? 0) > 0) ? (
          <div className="mt-4 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] px-4 py-2.5 text-xs font-medium text-[#15803D]">
            Refundable Deposit: <strong>Already Paid</strong> (₹
            {(
              (booking.verifiedDepositPaise || booking.depositPaise || 0) / 100
            ).toLocaleString('en-IN')}
            )
          </div>
        ) : null}

        {/* Prominent Hall Number & Cabin Number Highlight */}
        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#D4E2F4] bg-gradient-to-br from-[#F4F8FF] to-[#FFFFFF] p-5 sm:flex-row sm:items-center lg:col-span-5">
            <div>
              <p className="text-[11px] font-semibold tracking-wider text-[#477BC4] uppercase">
                Allocated Hall
              </p>
              <p className="mt-1 text-2xl font-extrabold tracking-tight text-[#29384C] sm:text-3xl">
                {hallNumber}
              </p>
              <p className="mt-0.5 text-xs font-medium text-[#64748B]">
                {booking.hall.name}
                {booking.hall.totalCapacity
                  ? ` • ${booking.hall.totalCapacity} Cabins`
                  : ''}
              </p>
            </div>

            <div className="rounded-2xl border border-[#D4E2F4] bg-[#FFFFFF] px-5 py-3 text-left shadow-xs sm:text-right">
              <p className="text-[11px] font-semibold tracking-wider text-[#64748B] uppercase">
                Cabin Number
              </p>
              <p className="tabular-nums-jakarta mt-0.5 text-2xl font-extrabold text-[#477BC4] sm:text-3xl">
                {booking.seat.seatNumber}
              </p>
            </div>
          </div>

          {/* Allocation Details Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:col-span-7">
            <div className="rounded-xl border border-[#E3EAF2] bg-[#FAFBFD] p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#64748B]">
                <Layers className="h-3.5 w-3.5 text-[#477BC4]" />
                Row Number
              </p>
              <p className="mt-1 text-sm font-bold text-[#29384C]">
                {booking.seat.rowIndex ? `Row ${booking.seat.rowIndex}` : '—'}
              </p>
            </div>

            <div className="rounded-xl border border-[#E3EAF2] bg-[#FAFBFD] p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#64748B]">
                <Clock className="h-3.5 w-3.5 text-[#477BC4]" />
                Study Slot
              </p>
              <p className="mt-1 text-sm font-bold text-[#29384C]">
                {booking.timeSlot.name}
              </p>
            </div>

            <div className="rounded-xl border border-[#E3EAF2] bg-[#FAFBFD] p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#64748B]">
                <Building2 className="h-3.5 w-3.5 text-[#477BC4]" />
                Membership Plan
              </p>
              <p className="mt-1 text-sm font-bold text-[#29384C]">
                {booking.plan.name}
              </p>
            </div>

            <div className="rounded-xl border border-[#E3EAF2] bg-[#FAFBFD] p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#64748B]">
                <Calendar className="h-3.5 w-3.5 text-[#477BC4]" />
                Allocation Date
              </p>
              <p className="mt-1 text-sm font-bold text-[#29384C]">
                {formatIstDate(booking.confirmedAt ?? booking.startDate)}
              </p>
            </div>

            <div className="col-span-2 rounded-xl border border-[#E3EAF2] bg-[#FAFBFD] p-3.5 sm:col-span-2">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#64748B]">
                <Calendar className="h-3.5 w-3.5 text-[#477BC4]" />
                Membership Expiry Date
              </p>
              <p className="mt-1 text-sm font-bold text-[#29384C]">
                {formatIstDate(membership?.endDate ?? booking.endDate)}
              </p>
            </div>
          </div>
        </div>
      </motion.section>

      {/* Read-Only Seat Location Modal */}
      <AnimatePresence>
        {mapOpen ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="seat-location-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMapOpen(false)}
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
              className="relative z-10 flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-[22px] border border-[#E3EAF2] bg-[#FFFFFF] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#E3EAF2] bg-[#F4F8FF]/70 px-5 py-4">
                <div>
                  <h3
                    id="seat-location-modal-title"
                    className="text-base font-bold text-[#29384C]"
                  >
                    {hallNumber} — {booking.hall.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    Your Seat:{' '}
                    <span className="font-bold text-[#477BC4]">
                      Cabin {booking.seat.seatNumber}
                    </span>{' '}
                    {booking.seat.rowIndex
                      ? `(Row ${booking.seat.rowIndex})`
                      : ''}{' '}
                    • Read-only layout view
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMapOpen(false)}
                  aria-label="Close seat location view"
                  className="cursor-pointer rounded-xl border border-[#E3EAF2] bg-white p-2 text-[#64748B] hover:bg-[#F4F8FF] hover:text-[#29384C]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="overflow-y-auto p-5">
                {/* Legend */}
                <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-[#E3EAF2] bg-[#FAFBFD] px-4 py-2.5 text-xs font-medium text-[#29384C]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded border border-[#477BC4] bg-[#E8F1FC]" />
                    Your Seat
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded border border-[#86CFA3] bg-[#F2FBF6]" />
                    Available
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded border border-[#F5B971] bg-[#FFF7ED]" />
                    Temporarily Reserved
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded border border-[#EDA4A4] bg-[#FDF2F2]" />
                    Confirmed Booking
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded border border-[#CBD5E1] bg-[#F1F5F9]" />
                    Blocked
                  </span>
                </div>

                {mapLoading ? (
                  <div className="flex items-center justify-center py-16 text-xs font-medium text-[#64748B]">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#477BC4]" />
                    Loading hall floor plan...
                  </div>
                ) : mapError ? (
                  <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs font-medium text-[#B91C1C]">
                    {mapError}
                  </div>
                ) : hallSeats ? (
                  <HallFloorPlan
                    hallCode={hallSeats.hall.code}
                    seats={hallSeats.seats}
                    selectedSeatId={booking.seat.id}
                    onSelectSeat={() => {}}
                    readOnly
                    highlightLabel="Your Seat"
                    aisleAfterCols={hallSeats.hall.seatLayout?.aisleAfterCols}
                    entranceLabel={hallSeats.hall.seatLayout?.entranceLabel}
                  />
                ) : null}
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
      <RequestCancellationModal
        target={cancelTarget}
        onClose={() => setCancelTarget(null)}
        onSubmitted={(msg) => {
          setCancelBanner(msg);
          onUpdated?.();
        }}
      />
    </>
  );
}
