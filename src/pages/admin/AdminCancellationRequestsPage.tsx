import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Loader2,
  Search,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useNotifications } from '../../context/NotificationContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { apiFetch } from '../../services/apiClient';
import { cn } from '../../utils/cn';
import { formatIstTimestamp } from '../../utils/notificationIcons';
import { ADMIN_NAV_ITEMS } from './AdminDashboardPage';

interface CancellationRequestRow {
  id: string;
  requestCode: string;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  requestedAt: string;
  reviewedAt: string | null;
  adminRemarks: string | null;
  student: {
    id: string;
    fullName: string;
    studentRegId: string | null;
    email: string;
    photoUrl: string | null;
  };
  hall: { id: string; code: string; name: string };
  seat: { id: string; seatNumber: string; rowIndex: number };
  membership: {
    id: string;
    status: string;
    startDate: string;
    endDate: string;
    depositPaise: number;
  } | null;
  booking: {
    id: string;
    bookingCode: string;
    bookingStatus: string;
    paymentStatus: string;
    baseFeePaise: number;
    depositPaise: number;
    totalPayablePaise: number;
    paidPaise: number;
    startDate: string;
    endDate: string;
    plan: { id: string; name: string };
    depositTxns: Array<{ id: string; amountPaise: number; status: string }>;
  };
  reviewedBy: { id: string; fullName: string; email: string } | null;
}

interface SummaryCounts {
  allCount: number;
  pendingCount: number;
  approvedCount: number;
  rejectedCount: number;
}

function formatInr(paise: number): string {
  return `₹${Math.round(paise / 100).toLocaleString('en-IN')}`;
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

export default function AdminCancellationRequestsPage() {
  const { notifications } = useNotifications();
  const prefersReducedMotion = useReducedMotion();
  const [tab, setTab] = useState<'all' | 'pending' | 'approved' | 'rejected'>(
    'pending',
  );
  const [search, setSearch] = useState('');
  const [summary, setSummary] = useState<SummaryCounts>({
    allCount: 0,
    pendingCount: 0,
    approvedCount: 0,
    rejectedCount: 0,
  });
  const [requests, setRequests] = useState<CancellationRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');

  // Approve / Reject modals
  const [approveTarget, setApproveTarget] =
    useState<CancellationRequestRow | null>(null);
  const [approveRemarks, setApproveRemarks] = useState('');
  const [rejectTarget, setRejectTarget] =
    useState<CancellationRequestRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [processing, setProcessing] = useState(false);

  const loadRequests = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ tab });
      if (search.trim()) qs.set('search', search.trim());
      const res = await apiFetch<{
        success: boolean;
        summary: SummaryCounts;
        requests: CancellationRequestRow[];
      }>(`/api/admin/ops/cancellation-requests?${qs.toString()}`);
      setSummary(res.summary);
      setRequests(res.requests);
      setError('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load cancellation requests.',
      );
    } finally {
      setLoading(false);
    }
  }, [tab, search]);

  const latestNotifId = notifications[0]?.id;
  useEffect(() => {
    void loadRequests();
  }, [loadRequests, latestNotifId]);

  const handleApprove = async () => {
    if (!approveTarget || processing) return;
    setProcessing(true);
    setError('');
    try {
      const res = await apiFetch<{ success: boolean; message: string }>(
        `/api/admin/ops/cancellation-requests/${approveTarget.id}/approve`,
        {
          method: 'POST',
          body: JSON.stringify({ remarks: approveRemarks.trim() || undefined }),
        },
      );
      setBanner(res.message);
      setApproveTarget(null);
      setApproveRemarks('');
      await loadRequests();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to approve cancellation request.',
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget || processing || rejectReason.trim().length < 3) return;
    setProcessing(true);
    setError('');
    try {
      const res = await apiFetch<{ success: boolean; message: string }>(
        `/api/admin/ops/cancellation-requests/${rejectTarget.id}/reject`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: rejectReason.trim() }),
        },
      );
      setBanner(res.message);
      setRejectTarget(null);
      setRejectReason('');
      await loadRequests();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to reject cancellation request.',
      );
    } finally {
      setProcessing(false);
    }
  };

  return (
    <DashboardLayout title="Cancellation Requests" navItems={ADMIN_NAV_ITEMS}>
      <div className="space-y-5">
        {banner ? (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-2xl border border-[#BBF7D0] bg-[#ECFDF5] p-4 text-sm font-medium text-[#15803D]"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span>{banner}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner('')}
              className="cursor-pointer text-xs font-semibold hover:underline"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {/* Tabs & Search Bar */}
        <div className="flex flex-col justify-between gap-3 rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-4 shadow-xs lg:flex-row lg:items-center">
          <div className="flex flex-wrap items-center gap-2">
            {[
              {
                key: 'all' as const,
                label: 'All Requests',
                count: summary.allCount,
              },
              {
                key: 'pending' as const,
                label: 'Pending Requests',
                count: summary.pendingCount,
              },
              {
                key: 'approved' as const,
                label: 'Approved Requests',
                count: summary.approvedCount,
              },
              {
                key: 'rejected' as const,
                label: 'Rejected Requests',
                count: summary.rejectedCount,
              },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={cn(
                  'cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors',
                  tab === t.key
                    ? 'bg-[#477BC4] text-white'
                    : 'border border-[#E3EAF2] bg-[#FAFBFD] text-[#64748B] hover:bg-[#F4F8FF]',
                )}
              >
                {t.label} ({t.count})
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student, ID, cabin..."
              className="w-full rounded-xl border border-[#E3EAF2] bg-[#FAFBFD] py-2 pr-3 pl-9 text-xs text-[#29384C] focus:border-[#477BC4] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Requests List */}
        {loading ? (
          <div className="flex items-center justify-center py-16 text-sm text-[#64748B]">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#477BC4]" />
            Loading cancellation requests...
          </div>
        ) : requests.length === 0 ? (
          <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-12 text-center shadow-xs">
            <XCircle className="mx-auto h-10 w-10 text-[#94A3B8]" />
            <p className="mt-3 text-sm font-semibold text-[#29384C]">
              No cancellation requests found
            </p>
            <p className="mt-1 text-xs text-[#64748B]">
              Requests submitted by students will appear here for review.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {requests.map((r) => {
              const depositHeld = r.booking.depositTxns
                .filter(
                  (d) =>
                    d.status === 'COLLECTED' || d.status === 'REFUND_PENDING',
                )
                .reduce((sum, d) => sum + d.amountPaise, 0);

              return (
                <div
                  key={r.id}
                  className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-5 shadow-xs"
                >
                  <div className="flex flex-col justify-between gap-4 border-b border-[#F1F5F9] pb-4 lg:flex-row lg:items-center">
                    <div className="flex items-center gap-3.5">
                      {r.student.photoUrl ? (
                        <img
                          src={r.student.photoUrl}
                          alt={r.student.fullName}
                          className="h-12 w-12 shrink-0 rounded-full border border-[#E3EAF2] object-cover"
                        />
                      ) : (
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#E3EAF2] bg-[#F4F8FF] text-[#477BC4]">
                          <User className="h-5 w-5" />
                        </span>
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-[#29384C]">
                            {r.student.fullName}
                          </h3>
                          <span className="tabular-nums-jakarta text-xs font-semibold text-[#477BC4]">
                            {r.student.studentRegId || 'No ID'}
                          </span>
                          <span
                            className={cn(
                              'rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                              r.status === 'PENDING'
                                ? 'bg-[#FEF3C7] text-[#B45309]'
                                : r.status === 'APPROVED'
                                  ? 'bg-[#ECFDF5] text-[#15803D]'
                                  : 'bg-[#FEE2E2] text-[#B91C1C]',
                            )}
                          >
                            {r.status}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#64748B]">
                          Request {r.requestCode} • Booking{' '}
                          {r.booking.bookingCode} • Requested{' '}
                          {formatIstTimestamp(r.requestedAt)} IST
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/admin/students/${r.student.id}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-white px-3 py-2 text-xs font-semibold text-[#477BC4] hover:bg-[#F4F8FF]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>View Student Profile</span>
                      </Link>

                      {r.status === 'PENDING' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setApproveTarget(r);
                              setApproveRemarks('');
                            }}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#047857]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Approve Cancellation</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectTarget(r);
                              setRejectReason('');
                            }}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2 text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2]"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Reject Cancellation</span>
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4 lg:grid-cols-6">
                    <div>
                      <dt className="text-[#64748B]">Hall</dt>
                      <dd className="mt-0.5 font-semibold text-[#29384C]">
                        {r.hall.code} — {r.hall.name}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Cabin Number</dt>
                      <dd className="tabular-nums-jakarta mt-0.5 font-bold text-[#477BC4]">
                        {r.seat.seatNumber}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Membership Plan</dt>
                      <dd className="mt-0.5 font-semibold text-[#29384C]">
                        {r.booking.plan.name}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Expiry Date</dt>
                      <dd className="mt-0.5 font-semibold text-[#29384C]">
                        {formatIstDate(
                          r.membership?.endDate ?? r.booking.endDate,
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Paid Amount</dt>
                      <dd className="tabular-nums-jakarta mt-0.5 font-semibold text-[#29384C]">
                        {formatInr(r.booking.paidPaise)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Refundable Deposit</dt>
                      <dd className="tabular-nums-jakarta mt-0.5 font-semibold text-[#B45309]">
                        {depositHeld > 0 ? formatInr(depositHeld) : 'None'}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-3 rounded-xl border border-[#E3EAF2] bg-[#FAFBFD] px-3.5 py-2.5 text-xs">
                    <span className="font-semibold text-[#29384C]">
                      Cancellation Reason:{' '}
                    </span>
                    <span className="text-[#64748B]">{r.reason}</span>
                  </div>

                  {r.adminRemarks ? (
                    <div className="mt-2 rounded-xl border border-[#D4E2F4] bg-[#F4F8FF]/60 px-3.5 py-2 text-xs text-[#29384C]">
                      <span className="font-semibold">Admin Remarks: </span>
                      <span>{r.adminRemarks}</span>
                      {r.reviewedBy ? (
                        <span className="ml-2 text-[11px] text-[#64748B]">
                          (by {r.reviewedBy.fullName})
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Approve Cancellation Confirmation Modal */}
      <AnimatePresence>
        {approveTarget ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="approve-cancel-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !processing && setApproveTarget(null)}
              className="fixed inset-0 bg-[#29384C]/35 backdrop-blur-[2px]"
            />
            <motion.div
              initial={
                prefersReducedMotion
                  ? { opacity: 1 }
                  : { opacity: 0, scale: 0.97, y: 8 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.97, y: 8 }
              }
              className="relative z-10 w-full max-w-md overflow-hidden rounded-[22px] border border-[#E3EAF2] bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#E3EAF2] bg-[#FAFBFD] px-5 py-4">
                <h3
                  id="approve-cancel-title"
                  className="text-base font-bold text-[#29384C]"
                >
                  Approve Cancellation
                </h3>
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => setApproveTarget(null)}
                  className="cursor-pointer rounded-lg p-1 text-[#64748B] hover:bg-[#F4F8FF]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-4 p-5 text-xs">
                <div className="flex items-start gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5 text-[#92400E]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
                  <p className="leading-relaxed font-medium">
                    Approving this cancellation will terminate the
                    student&apos;s active seat booking and release the allocated
                    cabin for other students.
                  </p>
                </div>
                <p className="text-[#64748B]">
                  Student:{' '}
                  <strong className="text-[#29384C]">
                    {approveTarget.student.fullName}
                  </strong>{' '}
                  • Cabin{' '}
                  <strong className="text-[#477BC4]">
                    {approveTarget.seat.seatNumber}
                  </strong>{' '}
                  ({approveTarget.hall.name})
                </p>
                <div>
                  <label className="mb-1 block font-semibold text-[#29384C]">
                    Approval Remarks (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={approveRemarks}
                    onChange={(e) => setApproveRemarks(e.target.value)}
                    placeholder="Optional notes regarding cabin release or deposit settlement..."
                    className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2 text-xs focus:border-[#477BC4] focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E3EAF2] bg-[#FAFBFD] px-5 py-3.5">
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => setApproveTarget(null)}
                  className="cursor-pointer rounded-xl border border-[#E3EAF2] bg-white px-4 py-2 text-xs font-semibold text-[#64748B]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => void handleApprove()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-[#047857] disabled:opacity-50"
                >
                  {processing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  <span>Confirm Approval</span>
                </button>
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Reject Cancellation Modal */}
      <AnimatePresence>
        {rejectTarget ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reject-cancel-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !processing && setRejectTarget(null)}
              className="fixed inset-0 bg-[#29384C]/35 backdrop-blur-[2px]"
            />
            <motion.form
              onSubmit={(e) => void handleReject(e)}
              initial={
                prefersReducedMotion
                  ? { opacity: 1 }
                  : { opacity: 0, scale: 0.97, y: 8 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.97, y: 8 }
              }
              className="relative z-10 w-full max-w-md overflow-hidden rounded-[22px] border border-[#FECACA] bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#FEE2E2] bg-[#FEF2F2]/75 px-5 py-4">
                <h3
                  id="reject-cancel-title"
                  className="text-base font-bold text-[#991B1B]"
                >
                  Reject Cancellation Request
                </h3>
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => setRejectTarget(null)}
                  className="cursor-pointer rounded-lg p-1 text-[#64748B] hover:bg-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-3 p-5 text-xs">
                <p className="text-[#64748B]">
                  Rejecting this request will preserve{' '}
                  <strong className="text-[#29384C]">
                    {rejectTarget.student.fullName}
                  </strong>
                  &apos;s confirmed booking and Cabin{' '}
                  <strong className="text-[#477BC4]">
                    {rejectTarget.seat.seatNumber}
                  </strong>
                  .
                </p>
                <div>
                  <label className="mb-1 block font-semibold text-[#29384C]">
                    Rejection Reason <span className="text-[#DC2626]">*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    minLength={3}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Enter reason for rejecting cancellation..."
                    className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2 text-xs focus:border-[#DC2626] focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E3EAF2] bg-[#FAFBFD] px-5 py-3.5">
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => setRejectTarget(null)}
                  className="cursor-pointer rounded-xl border border-[#E3EAF2] bg-white px-4 py-2 text-xs font-semibold text-[#64748B]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processing || rejectReason.trim().length < 3}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#DC2626] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50"
                >
                  {processing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5" />
                  )}
                  <span>Confirm Rejection</span>
                </button>
              </div>
            </motion.form>
          </div>
        ) : null}
      </AnimatePresence>
    </DashboardLayout>
  );
}
