import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Loader2,
  MessageSquareMore,
  X,
  XCircle,
} from 'lucide-react';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { apiFetch } from '../../services/apiClient';
import { ADMIN_NAV_ITEMS } from './AdminDashboardPage';

interface PaymentRow {
  id: string;
  receiptNumber: string | null;
  amountPaise: number;
  method: string;
  status: string;
  transactionRef: string | null;
  remarks: string | null;
  createdAt: string;
  user: { fullName: string; studentRegId: string | null; email: string };
  booking: {
    bookingCode: string;
    hall: { name: string };
    seat: { seatNumber: string };
    plan: { name: string };
  };
  proofs: Array<{ id: string; originalName: string; mimeType: string }>;
}

interface DepositRow {
  id: string;
  amountPaise: number;
  status: string;
  user: { fullName: string; studentRegId: string | null };
  booking: { bookingCode: string };
}

interface RefundRow {
  id: string;
  requestedAmountPaise: number;
  approvedAmountPaise: number | null;
  status: string;
  reason: string;
  user: { fullName: string; studentRegId: string | null };
  booking: { bookingCode: string };
}

interface RenewalRow {
  id: string;
  bookingCode: string;
  bookingStatus: string;
  startDate: string;
  endDate: string;
  totalPayablePaise: number;
  createdAt: string;
  pricingSnapshot: {
    previousPlanName?: string;
    previousEndDate?: string;
  } | null;
  student: { fullName: string; studentRegId: string | null };
  hall: { name: string };
  seat: { seatNumber: string };
  plan: { name: string; durationValue: number; durationUnit: string };
  payments: Array<{
    id: string;
    amountPaise: number;
    status: string;
    transactionRef: string | null;
    remarks: string | null;
    proofs: Array<{ id: string }>;
  }>;
}

export default function AdminPaymentsPage() {
  const [tab, setTab] = useState<
    'pending' | 'renewals' | 'all' | 'deposits' | 'refunds'
  >('pending');
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [renewals, setRenewals] = useState<RenewalRow[]>([]);
  const [deposits, setDeposits] = useState<DepositRow[]>([]);
  const [refunds, setRefunds] = useState<RefundRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadTab = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === 'pending') {
        const res = await apiFetch<{ success: boolean; payments: PaymentRow[] }>(
          '/api/admin/ops/payments/pending',
        );
        setPayments(res.payments);
      } else if (tab === 'renewals') {
        const res = await apiFetch<{ success: boolean; renewals: RenewalRow[] }>(
          '/api/admin/ops/renewals',
        );
        setRenewals(res.renewals);
      } else if (tab === 'all') {
        const res = await apiFetch<{ success: boolean; payments: PaymentRow[] }>(
          '/api/admin/ops/payments',
        );
        setPayments(res.payments);
      } else if (tab === 'deposits') {
        const res = await apiFetch<{ success: boolean; deposits: DepositRow[] }>(
          '/api/admin/ops/deposits',
        );
        setDeposits(res.deposits);
      } else {
        const res = await apiFetch<{ success: boolean; refunds: RefundRow[] }>(
          '/api/admin/ops/refunds',
        );
        setRefunds(res.refunds);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data.');
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    void loadTab();
  }, [loadTab]);

  const handleVerify = async (paymentId: string) => {
    setBusyId(paymentId);
    setError(null);
    try {
      const res = await apiFetch<{ success: boolean; receiptNumber: string }>(
        `/api/admin/ops/payments/${paymentId}/verify`,
        { method: 'POST', body: JSON.stringify({}) },
      );
      setSuccessMsg(
        `Payment verified! Receipt ${res.receiptNumber} issued and seat confirmed.`,
      );
      await loadTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (paymentId: string) => {
    const reason = window.prompt('Reason for rejecting this payment:');
    if (!reason?.trim()) return;
    setBusyId(paymentId);
    try {
      await apiFetch(`/api/admin/ops/payments/${paymentId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason.trim() }),
      });
      setSuccessMsg('Payment rejected and seat hold released.');
      await loadTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reject.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRequestInfo = async (paymentId: string) => {
    const remarks = window.prompt(
      'Message to student (e.g. Upload clearer screenshot):',
    );
    if (!remarks?.trim()) return;
    setBusyId(paymentId);
    try {
      await apiFetch(`/api/admin/ops/payments/${paymentId}/request-info`, {
        method: 'POST',
        body: JSON.stringify({ remarks: remarks.trim() }),
      });
      setSuccessMsg('Student notified to submit clearer proof.');
      await loadTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DashboardLayout title="Payment Management" navItems={ADMIN_NAV_ITEMS}>
      <div className="space-y-5">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['pending', 'Pending Verification'],
              ['renewals', 'Renewal Requests'],
              ['all', 'All Payments'],
              ['deposits', 'Security Deposits'],
              ['refunds', 'Refund Requests'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                tab === key
                  ? 'bg-[#477BC4] text-white'
                  : 'border border-[#E3EAF2] bg-white text-[#64748B] hover:bg-[#F4F8FF]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {error ? (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">
            {error}
          </div>
        ) : null}
        {successMsg ? (
          <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-sm text-[#166534]">
            {successMsg}
          </div>
        ) : null}

        <div className="rounded-[20px] border border-[#E3EAF2] bg-white p-5 shadow-xs">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-xs text-[#64748B]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#477BC4]" />
              Loading records...
            </div>
          ) : tab === 'renewals' ? (
            <div className="space-y-4">
              {renewals.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#64748B]">
                  No membership renewal requests yet.
                </p>
              ) : (
                renewals.map((r) => {
                  const p = r.payments[0];
                  return (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E3EAF2] bg-[#F8FAFC] p-4 text-xs"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-[#477BC4]">
                            {r.bookingCode}
                          </span>
                          <span className="rounded-full bg-[#E8F1FC] px-2 py-0.5 text-[10px] font-semibold text-[#1E4E8C]">
                            {r.bookingStatus.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="mt-1 text-sm font-bold text-[#29384C]">
                          {r.student.fullName} (
                          {r.student.studentRegId || 'Student'}) — ₹
                          {(r.totalPayablePaise / 100).toLocaleString('en-IN')}
                        </p>
                        <p className="text-[#64748B]">
                          {r.hall.name} • Seat {r.seat.seatNumber} • Renewal
                          Plan: <strong>{r.plan.name}</strong> (
                          {r.startDate.slice(0, 10)} → {r.endDate.slice(0, 10)})
                        </p>
                        {r.pricingSnapshot?.previousPlanName ? (
                          <p className="text-[11px] text-[#64748B]">
                            Previous: {r.pricingSnapshot.previousPlanName} (ended{' '}
                            {r.pricingSnapshot.previousEndDate}) • Requested:{' '}
                            {r.createdAt.slice(0, 10)}
                            {p?.transactionRef
                              ? ` • UTR: ${p.transactionRef}`
                              : ''}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {p && p.proofs.length > 0 ? (
                          <button
                            type="button"
                            onClick={() =>
                              setProofPreviewUrl(
                                `/api/admin/ops/payments/${p.id}/proof`,
                              )
                            }
                            className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#E3EAF2] bg-white px-3 py-2 font-semibold text-[#29384C]"
                          >
                            <Eye className="h-3.5 w-3.5 text-[#477BC4]" />
                            View Proof
                          </button>
                        ) : null}

                        {p &&
                        p.status !== 'VERIFIED' &&
                        p.status !== 'REJECTED' ? (
                          <>
                            <button
                              type="button"
                              disabled={busyId === p.id}
                              onClick={() => void handleVerify(p.id)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[#15803D] px-3 py-2 font-semibold text-white disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Approve Payment
                            </button>
                            <button
                              type="button"
                              disabled={busyId === p.id}
                              onClick={() => void handleReject(p.id)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 font-semibold text-[#B91C1C]"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject Payment
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : tab === 'deposits' ? (
            <div className="space-y-3">
              {deposits.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#64748B]">
                  No security deposit transactions yet.
                </p>
              ) : (
                deposits.map((d) => (
                  <div
                    key={d.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] p-4 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#29384C]">
                        {d.user.fullName} ({d.user.studentRegId || 'Student'})
                      </p>
                      <p className="text-[#64748B]">
                        Booking {d.booking.bookingCode} • ₹
                        {(d.amountPaise / 100).toLocaleString('en-IN')} • Status:{' '}
                        <strong>{d.status}</strong>
                      </p>
                    </div>
                    {d.status === 'COLLECTED' ? (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(
                              `/api/admin/ops/deposits/${d.id}/refund`,
                              {
                                method: 'POST',
                                body: JSON.stringify({ status: 'REFUNDED' }),
                              },
                            );
                            await loadTab();
                          }}
                          className="cursor-pointer rounded-lg bg-[#15803D] px-3 py-1.5 font-semibold text-white"
                        >
                          Mark Refunded
                        </button>
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          ) : tab === 'refunds' ? (
            <div className="space-y-3">
              {refunds.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#64748B]">
                  No refund requests yet.
                </p>
              ) : (
                refunds.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] p-4 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#29384C]">
                        {r.user.fullName} — {r.booking.bookingCode}
                      </p>
                      <p className="text-[#64748B]">
                        Requested: ₹
                        {(r.requestedAmountPaise / 100).toLocaleString('en-IN')}{' '}
                        • {r.reason} • <strong>{r.status}</strong>
                      </p>
                    </div>
                    {r.status === 'REQUESTED' ? (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(
                              `/api/admin/ops/refunds/${r.id}/process`,
                              {
                                method: 'POST',
                                body: JSON.stringify({ status: 'COMPLETED' }),
                              },
                            );
                            await loadTab();
                          }}
                          className="cursor-pointer rounded-lg bg-[#15803D] px-3 py-1.5 font-semibold text-white"
                        >
                          Approve & Complete
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(
                              `/api/admin/ops/refunds/${r.id}/process`,
                              {
                                method: 'POST',
                                body: JSON.stringify({ status: 'REJECTED' }),
                              },
                            );
                            await loadTab();
                          }}
                          className="cursor-pointer rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 font-semibold text-[#B91C1C]"
                        >
                          Reject
                        </button>
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          ) : payments.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#64748B]">
              No payment records in this queue.
            </p>
          ) : (
            <div className="space-y-4">
              {payments.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E3EAF2] bg-[#F8FAFC] p-4 text-xs"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#477BC4]">
                        {p.booking.bookingCode}
                      </span>
                      <span className="rounded-full bg-[#E4EDFA] px-2 py-0.5 text-[10px] font-semibold text-[#29384C]">
                        {p.status.replace(/_/g, ' ')}
                      </span>
                      {p.receiptNumber ? (
                        <span className="text-[11px] font-semibold text-[#15803D]">
                          {p.receiptNumber}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-sm font-bold text-[#29384C]">
                      {p.user.fullName} ({p.user.studentRegId || 'Student'}) — ₹
                      {(p.amountPaise / 100).toLocaleString('en-IN')}
                    </p>
                    <p className="text-[#64748B]">
                      {p.booking.hall.name} • Seat {p.booking.seat.seatNumber}{' '}
                      • {p.booking.plan.name}
                      {p.transactionRef ? ` • UTR: ${p.transactionRef}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {p.proofs.length > 0 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setProofPreviewUrl(
                            `/api/admin/ops/payments/${p.id}/proof`,
                          )
                        }
                        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#E3EAF2] bg-white px-3 py-2 font-semibold text-[#29384C] hover:bg-[#F4F8FF]"
                      >
                        <Eye className="h-3.5 w-3.5 text-[#477BC4]" />
                        View Proof
                      </button>
                    ) : null}

                    {p.status !== 'VERIFIED' && p.status !== 'REJECTED' ? (
                      <>
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => void handleVerify(p.id)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[#15803D] px-3 py-2 font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verify & Confirm Seat
                        </button>
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => void handleRequestInfo(p.id)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#E3EAF2] bg-white px-3 py-2 font-semibold text-[#477BC4]"
                        >
                          <MessageSquareMore className="h-3.5 w-3.5" />
                          Request Info
                        </button>
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => void handleReject(p.id)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 font-semibold text-[#B91C1C]"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {proofPreviewUrl ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#29384C]/45 p-4 backdrop-blur-[2px]">
          <div className="relative w-full max-w-2xl rounded-2xl bg-white p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between border-b border-[#E3EAF2] pb-2">
              <h3 className="text-sm font-bold text-[#29384C]">
                Payment Proof Preview
              </h3>
              <button
                type="button"
                onClick={() => setProofPreviewUrl(null)}
                className="cursor-pointer rounded-lg p-1 text-[#64748B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={proofPreviewUrl}
              alt="Student Payment Proof"
              className="max-h-[70vh] w-full rounded-xl object-contain"
            />
          </div>
        </div>
      ) : null}
    </DashboardLayout>
  );
}
