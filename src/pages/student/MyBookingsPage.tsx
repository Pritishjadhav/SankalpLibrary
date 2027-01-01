import { useCallback, useEffect, useState } from 'react';
import {
  CalendarCheck,
  CheckCircle2,
  Download,
  Loader2,
  Upload,
  XCircle,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import type { CancellationRequestItem } from '../../components/MyAllocatedSeatCard';
import {
  RequestCancellationModal,
  type CancellationTarget,
} from '../../components/RequestCancellationModal';
import { useNotifications } from '../../context/NotificationContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { apiFetch } from '../../services/apiClient';
import { STUDENT_NAV_ITEMS } from './StudentDashboardPage';

interface StudentBookingItem {
  id: string;
  bookingCode: string;
  startDate: string;
  endDate: string;
  bookingStatus: string;
  paymentStatus: string;
  admissionType?: string;
  depositVerificationStatus?: string;
  depositPaise?: number;
  paidPaise?: number;
  totalPayablePaise: number;
  adminRemarks: string | null;
  hall: { id: string; name: string; code: string; displayOrder?: number };
  seat: { id: string; seatNumber: string };
  timeSlot: { id: string; name: string; startTime: string; endTime: string };
  plan: { id: string; name: string };
  ticket: { ticketNumber: string } | null;
  cancellationRequests?: CancellationRequestItem[];
}

function formatInr(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN')}`;
}

export default function MyBookingsPage() {
  const { notifications } = useNotifications();
  const [searchParams] = useSearchParams();
  const [bookings, setBookings] = useState<StudentBookingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState('');
  const [uploadingId, setUploadingId] = useState<string | null>(
    searchParams.get('payDeposit'),
  );
  const [utrInput, setUtrInput] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<CancellationTarget | null>(
    null,
  );

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        success: boolean;
        bookings: StudentBookingItem[];
      }>('/api/booking/my');
      setBookings(res.bookings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load bookings.');
    } finally {
      setLoading(false);
    }
  }, []);

  const latestNotifId = notifications[0]?.id;
  useEffect(() => {
    void loadBookings();
  }, [loadBookings, latestNotifId]);

  const handleProofSubmit = async (
    e: React.FormEvent,
    booking: StudentBookingItem,
  ) => {
    e.preventDefault();
    if (!proofFile) return;
    setSubmitting(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', proofFile);
      fd.append('paymentMethod', 'UPI_QR');
      const outstandingPaise =
        booking.admissionType === 'OLD_ADMISSION' &&
        booking.depositVerificationStatus === 'REJECTED'
          ? Math.max(
              booking.depositPaise ?? 0,
              booking.totalPayablePaise - (booking.paidPaise ?? 0),
            )
          : booking.totalPayablePaise;
      fd.append('amountPaid', String(outstandingPaise / 100));
      if (utrInput.trim()) {
        fd.append('transactionRef', utrInput.trim());
      }
      await apiFetch(`/api/booking/${booking.id}/payment-proof`, {
        method: 'POST',
        body: fd,
      });
      setUploadingId(null);
      setProofFile(null);
      setUtrInput('');
      await loadBookings();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to upload payment proof.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    const reason = window.prompt('Reason for cancellation:');
    if (!reason?.trim()) return;
    try {
      await apiFetch(`/api/booking/${bookingId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason.trim() }),
      });
      await loadBookings();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not cancel booking.',
      );
    }
  };

  return (
    <DashboardLayout title="My Bookings" navItems={STUDENT_NAV_ITEMS}>
      <div className="space-y-5">
        {successBanner ? (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] px-4 py-3 text-sm font-medium text-[#15803D]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successBanner}</span>
          </div>
        ) : null}

        {error ? (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">
            {error}
          </div>
        ) : null}

        {loading ? (
          <div className="flex items-center justify-center py-16 text-sm text-[#64748B]">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#477BC4]" />
            Loading your bookings...
          </div>
        ) : bookings.length === 0 ? (
          <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-10 text-center shadow-xs">
            <CalendarCheck className="mx-auto h-10 w-10 text-[#94A3B8]" />
            <h2 className="mt-3 text-base font-bold text-[#29384C]">
              No Seat Bookings Yet
            </h2>
            <p className="mt-1 text-xs text-[#64748B]">
              Select a study hall and reserve your preferred seat cabin.
            </p>
            <Link
              to="/student/book-seat"
              className="mt-4 inline-flex items-center rounded-xl bg-[#477BC4] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#3A68A9]"
            >
              Book a Seat
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {bookings.map((b) => {
              const needsOutstandingDeposit =
                b.admissionType === 'OLD_ADMISSION' &&
                b.depositVerificationStatus === 'REJECTED' &&
                (b.paidPaise ?? 0) < b.totalPayablePaise;
              const outstandingDepositPaise = Math.max(
                b.depositPaise ?? 0,
                b.totalPayablePaise - (b.paidPaise ?? 0),
              );
              const canUploadProof =
                needsOutstandingDeposit ||
                [
                  'CHECKOUT_HOLD',
                  'EXPIRED',
                  'ADDITIONAL_INFO_REQUIRED',
                  'REJECTED',
                ].includes(b.bookingStatus);
              const isConfirmed = b.bookingStatus === 'CONFIRMED';
              const latestCancelReq = b.cancellationRequests?.[0] ?? null;
              const hasPendingCancel = latestCancelReq?.status === 'PENDING';
              const hallNumMatch = /\d+/.exec(b.hall.code);
              const hallNumber = hallNumMatch
                ? `Hall No. ${Number(hallNumMatch[0])}`
                : b.hall.code;

              return (
                <div
                  key={b.id}
                  className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-[#477BC4]">
                          {b.bookingCode}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            isConfirmed
                              ? 'bg-[#DCFCE7] text-[#166534]'
                              : b.bookingStatus === 'CANCELLED' ||
                                  b.bookingStatus === 'REJECTED'
                                ? 'bg-[#FEE2E2] text-[#991B1B]'
                                : 'bg-[#FEF3C7] text-[#92400E]'
                          }`}
                        >
                          {b.bookingStatus.replace(/_/g, ' ')}
                        </span>
                        {latestCancelReq ? (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              latestCancelReq.status === 'PENDING'
                                ? 'bg-[#FEF3C7] text-[#B45309]'
                                : latestCancelReq.status === 'APPROVED'
                                  ? 'bg-[#ECFDF5] text-[#15803D]'
                                  : 'bg-[#FEE2E2] text-[#B91C1C]'
                            }`}
                          >
                            {latestCancelReq.status === 'PENDING'
                              ? 'Cancellation Pending'
                              : latestCancelReq.status === 'APPROVED'
                                ? 'Cancellation Approved'
                                : 'Cancellation Rejected'}
                          </span>
                        ) : null}
                      </div>
                      <h3 className="mt-1 text-base font-bold text-[#29384C]">
                        {b.hall.name} — Seat {b.seat.seatNumber}
                      </h3>
                      <p className="mt-0.5 text-xs text-[#64748B]">
                        {b.plan.name} • {b.timeSlot.name} ({b.timeSlot.startTime}–
                        {b.timeSlot.endTime})
                      </p>
                      <p className="mt-1 text-xs text-[#64748B]">
                        Validity:{' '}
                        <span className="font-semibold text-[#29384C]">
                          {b.startDate.slice(0, 10)} to {b.endDate.slice(0, 10)}
                        </span>{' '}
                        • Total:{' '}
                        <span className="font-semibold text-[#29384C]">
                          {formatInr(b.totalPayablePaise)}
                        </span>
                      </p>
                      {b.adminRemarks ? (
                        <p className="mt-2 rounded-lg bg-[#F4F8FF] px-3 py-1.5 text-xs text-[#29384C]">
                          Admin Note: {b.adminRemarks}
                        </p>
                      ) : null}
                      {latestCancelReq?.status === 'REJECTED' ? (
                        <p className="mt-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 text-xs text-[#991B1B]">
                          Cancellation Rejected:{' '}
                          {latestCancelReq.adminRemarks || 'No reason provided.'}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isConfirmed && b.ticket ? (
                        <a
                          href={`/api/booking/${b.id}/ticket/pdf`}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#477BC4] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#3A68A9]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download Seat Ticket
                        </a>
                      ) : null}

                      {canUploadProof ? (
                        <button
                          type="button"
                          onClick={() =>
                            setUploadingId(uploadingId === b.id ? null : b.id)
                          }
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#477BC4] bg-[#F4F8FF] px-3.5 py-2 text-xs font-semibold text-[#477BC4]"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          {needsOutstandingDeposit
                            ? `Pay Deposit (${formatInr(outstandingDepositPaise)})`
                            : 'Upload Payment Proof'}
                        </button>
                      ) : null}

                      {isConfirmed && !hasPendingCancel ? (
                        <button
                          type="button"
                          onClick={() =>
                            setCancelTarget({
                              bookingId: b.id,
                              bookingCode: b.bookingCode,
                              hallNumber,
                              hallName: b.hall.name,
                              cabinNumber: b.seat.seatNumber,
                              planName: b.plan.name,
                              startDate: b.startDate,
                              endDate: b.endDate,
                            })
                          }
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2]"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Request Cancellation
                        </button>
                      ) : !isConfirmed &&
                        !['CANCELLED', 'REJECTED', 'COMPLETED'].includes(
                          b.bookingStatus,
                        ) ? (
                        <button
                          type="button"
                          onClick={() => void handleCancelBooking(b.id)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B91C1C]"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Cancel Hold
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {needsOutstandingDeposit ? (
                    <div className="mt-3 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E]">
                      <strong>Outstanding Deposit Required:</strong> Your
                      previous offline refundable deposit could not be verified.
                      Please pay{' '}
                      <strong>{formatInr(outstandingDepositPaise)}</strong> and
                      upload payment proof below (UTR optional).
                    </div>
                  ) : null}

                  {uploadingId === b.id ? (
                    <form
                      onSubmit={(e) => void handleProofSubmit(e, b)}
                      className="mt-4 grid gap-3 border-t border-[#E3EAF2] pt-4 sm:grid-cols-3"
                    >
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,.pdf"
                        onChange={(e) =>
                          setProofFile(e.target.files?.[0] ?? null)
                        }
                        className="text-xs text-[#29384C]"
                        required
                      />
                      <input
                        type="text"
                        value={utrInput}
                        onChange={(e) => setUtrInput(e.target.value)}
                        placeholder="UTR / Reference (Optional)"
                        className="rounded-xl border border-[#E3EAF2] px-3 py-2 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={!proofFile || submitting}
                        className="cursor-pointer rounded-xl bg-[#477BC4] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        {submitting ? 'Submitting...' : 'Submit Proof'}
                      </button>
                    </form>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <RequestCancellationModal
        target={cancelTarget}
        onClose={() => setCancelTarget(null)}
        onSubmitted={(msg) => {
          setSuccessBanner(msg);
          void loadBookings();
        }}
      />
    </DashboardLayout>
  );
}
