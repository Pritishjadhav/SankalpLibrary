import { useCallback, useEffect, useState } from 'react';
import { Download, Loader2, Receipt, RefreshCw, X } from 'lucide-react';
import { PaymentSubmissionPanel } from '../../components/PaymentSubmissionPanel';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { apiFetch } from '../../services/apiClient';
import { STUDENT_NAV_ITEMS } from './StudentDashboardPage';

interface PaymentItem {
  id: string;
  receiptNumber: string | null;
  amountPaise: number;
  method: string;
  status: string;
  transactionRef: string | null;
  cashReceiptNo: string | null;
  paymentDate: string;
  verifiedAt: string | null;
  remarks: string | null;
  createdAt: string;
  booking: {
    id: string;
    bookingCode: string;
    bookingStatus: string;
    totalPayablePaise: number;
    hall: { name: string };
    seat: { seatNumber: string };
    plan: { name: string };
  };
}

interface RefundItem {
  id: string;
  requestedAmountPaise: number;
  approvedAmountPaise: number | null;
  status: string;
  reason: string;
  createdAt: string;
  booking: { bookingCode: string };
}

export default function PaymentHistoryPage() {
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [refunds, setRefunds] = useState<RefundItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [resubmitTarget, setResubmitTarget] = useState<PaymentItem | null>(
    null,
  );
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        success: boolean;
        payments: PaymentItem[];
        refunds: RefundItem[];
      }>('/api/booking/my-payments');
      setPayments(res.payments);
      setRefunds(res.refunds);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  return (
    <DashboardLayout title="Payment History" navItems={STUDENT_NAV_ITEMS}>
      <div className="space-y-6">
        {successMsg ? (
          <div className="rounded-xl border border-[#BBF7D0] bg-[#F2FBF6] px-4 py-3 text-sm text-[#1B5E3A]">
            {successMsg}
          </div>
        ) : null}

        {loading ? (
          <div className="flex items-center justify-center py-16 text-sm text-[#64748B]">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#477BC4]" />
            Loading payment history...
          </div>
        ) : (
          <>
            <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-5 shadow-xs">
              <h2 className="text-sm font-bold text-[#29384C]">
                Payment Transactions
              </h2>

              {payments.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#64748B]">
                  <Receipt className="mx-auto mb-2 h-8 w-8 text-[#94A3B8]" />
                  No payments recorded yet.
                </div>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E3EAF2] text-[#64748B]">
                        <th className="py-2.5 pr-4 font-semibold">Submitted</th>
                        <th className="py-2.5 pr-4 font-semibold">
                          Booking &amp; Plan
                        </th>
                        <th className="py-2.5 pr-4 font-semibold">
                          Method &amp; Ref
                        </th>
                        <th className="py-2.5 pr-4 font-semibold">Amount</th>
                        <th className="py-2.5 pr-4 font-semibold">Status</th>
                        <th className="py-2.5 pr-4 font-semibold">
                          Remarks / Approved
                        </th>
                        <th className="py-2.5 font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E3EAF2]">
                      {payments.map((p) => (
                        <tr key={p.id}>
                          <td className="py-3 pr-4 text-[#64748B]">
                            {p.createdAt.slice(0, 10)}
                          </td>
                          <td className="py-3 pr-4">
                            <p className="font-semibold text-[#29384C]">
                              {p.booking.bookingCode} • {p.booking.plan.name}
                            </p>
                            <p className="text-[11px] text-[#64748B]">
                              {p.booking.hall.name} • Seat{' '}
                              {p.booking.seat.seatNumber}
                            </p>
                          </td>
                          <td className="py-3 pr-4 text-[#29384C]">
                            <span className="font-semibold">
                              {p.method === 'CASH' ? 'Cash' : 'UPI / QR'}
                            </span>
                            {p.cashReceiptNo ? (
                              <span className="block text-[10px] text-[#64748B]">
                                Receipt: {p.cashReceiptNo}
                              </span>
                            ) : p.transactionRef ? (
                              <span className="block text-[10px] text-[#64748B]">
                                UTR: {p.transactionRef}
                              </span>
                            ) : null}
                          </td>
                          <td className="py-3 pr-4 font-bold text-[#29384C]">
                            ₹{(p.amountPaise / 100).toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 pr-4">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                p.status === 'VERIFIED'
                                  ? 'bg-[#DCFCE7] text-[#166534]'
                                  : p.status === 'REJECTED'
                                    ? 'bg-[#FEE2E2] text-[#991B1B]'
                                    : 'bg-[#FEF3C7] text-[#92400E]'
                              }`}
                            >
                              {p.status === 'VERIFIED'
                                ? 'Approved'
                                : p.status === 'REJECTED'
                                  ? 'Rejected'
                                  : 'Pending Verification'}
                            </span>
                          </td>
                          <td className="py-3 pr-4 text-[11px] text-[#64748B]">
                            {p.verifiedAt ? (
                              <span className="block text-[#166534]">
                                Approved: {p.verifiedAt.slice(0, 10)}
                              </span>
                            ) : null}
                            {p.remarks ? <span>{p.remarks}</span> : '-'}
                          </td>
                          <td className="py-3">
                            {p.status === 'VERIFIED' && p.receiptNumber ? (
                              <a
                                href={`/api/booking/payments/${p.id}/receipt/pdf`}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#E4EDFA] px-2.5 py-1.5 text-[11px] font-semibold text-[#477BC4] hover:bg-[#D5E3F7]"
                              >
                                <Download className="h-3 w-3" />
                                {p.receiptNumber}
                              </a>
                            ) : p.status === 'REJECTED' ? (
                              <button
                                type="button"
                                onClick={() => setResubmitTarget(p)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#477BC4]/40 bg-[#F4F8FF] px-2.5 py-1.5 text-[11px] font-semibold text-[#477BC4]"
                              >
                                <RefreshCw className="h-3 w-3" />
                                Resubmit Proof
                              </button>
                            ) : (
                              <span className="text-[#94A3B8]">
                                Awaiting Admin
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {refunds.length > 0 ? (
              <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-5 shadow-xs">
                <h2 className="text-sm font-bold text-[#29384C]">
                  Refund Requests
                </h2>
                <div className="mt-3 space-y-2.5">
                  {refunds.map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] px-4 py-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[#29384C]">
                          {r.booking.bookingCode} — ₹
                          {(
                            (r.approvedAmountPaise ?? r.requestedAmountPaise) /
                            100
                          ).toLocaleString('en-IN')}
                        </p>
                        <p className="text-[#64748B]">{r.reason}</p>
                      </div>
                      <span className="rounded-full bg-[#E4EDFA] px-2.5 py-0.5 font-semibold text-[#477BC4]">
                        {r.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>

      {resubmitTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#29384C]/40 p-4 backdrop-blur-[2px]">
          <div className="my-8 w-full max-w-xl rounded-2xl border border-[#E3EAF2] bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#E3EAF2] pb-3">
              <h3 className="text-base font-bold text-[#29384C]">
                Resubmit Payment Proof ({resubmitTarget.booking.bookingCode})
              </h3>
              <button
                type="button"
                onClick={() => setResubmitTarget(null)}
                className="cursor-pointer rounded-lg p-1 text-[#64748B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <PaymentSubmissionPanel
              bookingId={resubmitTarget.booking.id}
              bookingCode={resubmitTarget.booking.bookingCode}
              totalPayablePaise={resubmitTarget.booking.totalPayablePaise}
              submitLabel="Resubmit Payment Proof"
              onSuccess={(msg) => {
                setResubmitTarget(null);
                setSuccessMsg(msg);
                void loadPayments();
              }}
            />
          </div>
        </div>
      ) : null}
    </DashboardLayout>
  );
}
