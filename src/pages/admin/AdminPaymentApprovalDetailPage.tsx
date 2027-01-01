import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Eye,
  Loader2,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { OfflineDepositVerificationCard } from '../../components/OfflineDepositVerificationCard';
import { apiFetch } from '../../services/apiClient';
import { ADMIN_NAV_ITEMS } from './AdminDashboardPage';

interface PaymentApprovalDetail {
  id: string;
  receiptNumber: string | null;
  amountPaise: number;
  method: string;
  status: string;
  transactionRef: string | null;
  cashReceiptNo: string | null;
  paymentDate: string;
  createdAt: string;
  verifiedAt: string | null;
  remarks: string | null;
  verifiedBy: { fullName: string; email: string } | null;
  user: {
    id: string;
    fullName: string;
    studentRegId: string | null;
    email: string;
    photoUrl: string | null;
    studentProfile: {
      mobileNumber: string;
      whatsappNumber: string;
      gender: string;
    } | null;
  };
  booking: {
    id: string;
    bookingCode: string;
    bookingStatus: string;
    startDate: string;
    endDate: string;
    baseFeePaise: number;
    extraChargesPaise?: number;
    depositPaise: number;
    totalPayablePaise: number;
    admissionType?: string;
    depositVerificationStatus?: string;
    verifiedDepositPaise?: number;
    depositPaidMethod?: string | null;
    depositPaidDate?: string | null;
    depositVerificationNote?: string | null;
    pricingSnapshot: { isRenewal?: boolean } | null;
    hall: { name: string; code: string };
    seat: { seatNumber: string };
    plan: { name: string; durationValue: number; durationUnit: string };
  };
  proofs: Array<{ id: string; originalName: string; mimeType: string }>;
}

export default function AdminPaymentApprovalDetailPage() {
  const { paymentId } = useParams<{ paymentId: string }>();
  const [payment, setPayment] = useState<PaymentApprovalDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [adminRemarks, setAdminRemarks] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [proofPreviewOpen, setProofPreviewOpen] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!paymentId) return;
    setLoading(true);
    try {
      const res = await apiFetch<{
        success: boolean;
        payment: PaymentApprovalDetail;
      }>(`/api/admin/ops/payment-approvals/${paymentId}`);
      setPayment(res.payment);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load payment details.',
      );
    } finally {
      setLoading(false);
    }
  }, [paymentId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleApprove = async () => {
    if (!payment) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ success: boolean; receiptNumber: string }>(
        `/api/admin/ops/payments/${payment.id}/verify`,
        {
          method: 'POST',
          body: JSON.stringify({ remarks: adminRemarks.trim() || undefined }),
        },
      );
      setApproveModalOpen(false);
      setSuccessMsg(
        `Payment approved! Official receipt ${res.receiptNumber} issued and seat booking confirmed.`,
      );
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed.');
      setApproveModalOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payment || !rejectReason.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/ops/payments/${payment.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: rejectReason.trim() }),
      });
      setRejectModalOpen(false);
      setSuccessMsg('Payment rejected and temporary seat hold released.');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rejection failed.');
    } finally {
      setBusy(false);
    }
  };

  const isPending =
    payment &&
    ['PROOF_SUBMITTED', 'UNDER_VERIFICATION', 'PARTIALLY_PAID'].includes(
      payment.status,
    );

  return (
    <DashboardLayout title="Payment Verification" navItems={ADMIN_NAV_ITEMS}>
      <div className="space-y-5">
        <Link
          to="/admin/payment-approvals"
          className="inline-flex items-center gap-2 rounded-xl border border-[#E3EAF2] bg-white px-3.5 py-2 text-xs font-semibold text-[#29384C] hover:bg-[#F4F8FF]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Payment Approvals
        </Link>

        {error ? (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">
            {error}
          </div>
        ) : null}
        {successMsg ? (
          <div className="rounded-xl border border-[#BBF7D0] bg-[#F2FBF6] px-4 py-3 text-sm text-[#1B5E3A]">
            {successMsg}
          </div>
        ) : null}

        {loading || !payment ? (
          <div className="flex items-center justify-center py-12 text-xs text-[#64748B]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#477BC4]" />
            Loading payment request...
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Student & Booking Info */}
            <div className="space-y-5 lg:col-span-7">
              <div className="rounded-[20px] border border-[#E3EAF2] bg-white p-6 shadow-xs">
                <div className="flex items-center gap-4 border-b border-[#E3EAF2] pb-4">
                  {payment.user.photoUrl ? (
                    <img
                      src={payment.user.photoUrl}
                      alt={payment.user.fullName}
                      className="h-14 w-14 rounded-full border border-[#E3EAF2] object-cover"
                    />
                  ) : (
                    <span className="flex h-14 w-14 items-center justify-center rounded-full border border-[#E3EAF2] bg-[#F4F8FF] text-[#477BC4]">
                      <User className="h-6 w-6" />
                    </span>
                  )}
                  <div>
                    <h2 className="text-base font-bold text-[#29384C]">
                      {payment.user.fullName}
                    </h2>
                    <p className="text-xs font-semibold text-[#477BC4]">
                      {payment.user.studentRegId || 'Student'} •{' '}
                      {payment.user.email}
                    </p>
                    {payment.user.studentProfile ? (
                      <p className="text-xs text-[#64748B]">
                        Mobile: {payment.user.studentProfile.mobileNumber} •{' '}
                        {payment.user.studentProfile.gender}
                      </p>
                    ) : null}
                  </div>
                </div>

                <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-[#64748B]">Booking Type</dt>
                    <dd className="font-bold text-[#29384C]">
                      {payment.booking.pricingSnapshot?.isRenewal
                        ? 'Membership Renewal'
                        : 'New Booking'}{' '}
                      ({payment.booking.bookingCode})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Hall &amp; Cabin</dt>
                    <dd className="font-bold text-[#29384C]">
                      {payment.booking.hall.name} — Cabin{' '}
                      {payment.booking.seat.seatNumber}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Membership Plan</dt>
                    <dd className="font-semibold text-[#29384C]">
                      {payment.booking.plan.name} (
                      {payment.booking.plan.durationValue}{' '}
                      {payment.booking.plan.durationUnit.toLowerCase()})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Period</dt>
                    <dd className="font-semibold text-[#29384C]">
                      {payment.booking.startDate.slice(0, 10)} →{' '}
                      {payment.booking.endDate.slice(0, 10)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Admission Type</dt>
                    <dd className="font-semibold text-[#29384C]">
                      {payment.booking.admissionType === 'OLD_ADMISSION'
                        ? 'Old Admission'
                        : 'New Admission'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Membership Fee / Deposit</dt>
                    <dd className="font-semibold text-[#29384C]">
                      ₹
                      {(
                        payment.booking.baseFeePaise / 100
                      ).toLocaleString('en-IN')}{' '}
                      / ₹
                      {(
                        payment.booking.depositPaise / 100
                      ).toLocaleString('en-IN')}
                    </dd>
                  </div>
                  {(payment.booking.extraChargesPaise ?? 0) > 0 ? (
                    <div>
                      <dt className="text-[#64748B]">Extra-Day Charges</dt>
                      <dd className="font-semibold text-[#29384C]">
                        ₹
                        {(
                          (payment.booking.extraChargesPaise ?? 0) / 100
                        ).toLocaleString('en-IN')}
                      </dd>
                    </div>
                  ) : null}
                  <div>
                    <dt className="text-[#64748B]">Total Payable Amount</dt>
                    <dd className="text-sm font-bold text-[#477BC4]">
                      ₹
                      {(
                        payment.booking.totalPayablePaise / 100
                      ).toLocaleString('en-IN')}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Payment Proof & Actions */}
              <div className="rounded-[20px] border border-[#E3EAF2] bg-white p-6 shadow-xs">
                <h3 className="text-sm font-bold text-[#29384C]">
                  Payment Proof &amp; Verification
                </h3>
                <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-[#64748B]">Payment Method</dt>
                    <dd className="font-bold text-[#29384C]">
                      {payment.method === 'CASH'
                        ? 'Cash (Library Reception)'
                        : 'UPI / QR Code'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">
                      {payment.method === 'CASH'
                        ? 'Cash Receipt Number'
                        : 'UPI Transaction Ref / UTR'}
                    </dt>
                    <dd className="font-semibold text-[#29384C]">
                      {payment.cashReceiptNo ||
                        payment.transactionRef ||
                        'Not Provided'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Payment Date</dt>
                    <dd className="font-semibold text-[#29384C]">
                      {payment.paymentDate.slice(0, 10)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Submitted On</dt>
                    <dd className="font-semibold text-[#29384C]">
                      {new Date(payment.createdAt).toLocaleString('en-IN', {
                        timeZone: 'Asia/Kolkata',
                      })}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Status</dt>
                    <dd className="font-bold text-[#477BC4]">
                      {payment.status === 'VERIFIED'
                        ? `Approved (${payment.receiptNumber || ''})`
                        : payment.status}
                    </dd>
                  </div>
                  {payment.remarks ? (
                    <div>
                      <dt className="text-[#64748B]">Remarks</dt>
                      <dd className="font-medium text-[#29384C]">
                        {payment.remarks}
                      </dd>
                    </div>
                  ) : null}
                </dl>

                {payment.proofs.length > 0 ? (
                  <div className="mt-5 flex flex-wrap gap-3 border-t border-[#E3EAF2] pt-4">
                    <button
                      type="button"
                      onClick={() => setProofPreviewOpen(true)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-[#F4F8FF] px-4 py-2 text-xs font-semibold text-[#477BC4]"
                    >
                      <Eye className="h-4 w-4" />
                      View Payment Proof
                    </button>
                    <a
                      href={`/api/admin/ops/payments/${payment.id}/proof?download=1`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-white px-4 py-2 text-xs font-semibold text-[#29384C] hover:bg-[#F8FAFC]"
                    >
                      <Download className="h-4 w-4" />
                      Download Payment Proof
                    </a>
                  </div>
                ) : null}

                <div className="mt-5">
                  <OfflineDepositVerificationCard
                    bookingId={payment.booking.id}
                    bookingCode={payment.booking.bookingCode}
                    bookingStatus={payment.booking.bookingStatus}
                    studentName={payment.user.fullName}
                    studentRegId={payment.user.studentRegId}
                    hallName={payment.booking.hall.name}
                    cabinNumber={payment.booking.seat.seatNumber}
                    planName={payment.booking.plan.name}
                    startDate={payment.booking.startDate}
                    endDate={payment.booking.endDate}
                    membershipAmountPaise={
                      payment.booking.baseFeePaise +
                      (payment.booking.extraChargesPaise ?? 0)
                    }
                    admissionType={payment.booking.admissionType}
                    depositVerificationStatus={
                      payment.booking.depositVerificationStatus
                    }
                    verifiedDepositPaise={payment.booking.verifiedDepositPaise}
                    depositPaidMethod={payment.booking.depositPaidMethod}
                    depositPaidDate={payment.booking.depositPaidDate}
                    depositVerificationNote={
                      payment.booking.depositVerificationNote
                    }
                    onUpdated={loadDetail}
                  />
                </div>

                {isPending ? (
                  <div className="mt-6 flex flex-wrap gap-3 border-t border-[#E3EAF2] pt-5">
                    <button
                      type="button"
                      onClick={() => setApproveModalOpen(true)}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#15803D] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#166534]"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Approve Payment
                    </button>
                    <button
                      type="button"
                      onClick={() => setRejectModalOpen(true)}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-5 py-2.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2]"
                    >
                      <XCircle className="h-4 w-4" />
                      Reject Payment
                    </button>
                  </div>
                ) : null}
              </div>
            </div>

            {/* Inline Proof Preview */}
            <div className="rounded-[20px] border border-[#E3EAF2] bg-white p-5 shadow-xs lg:col-span-5">
              <h3 className="mb-3 text-sm font-bold text-[#29384C]">
                Uploaded Receipt / Proof
              </h3>
              {payment.proofs.length > 0 ? (
                payment.proofs[0].mimeType === 'application/pdf' ? (
                  <iframe
                    title="Payment Proof PDF"
                    src={`/api/admin/ops/payments/${payment.id}/proof`}
                    className="h-96 w-full rounded-xl border border-[#E3EAF2]"
                  />
                ) : (
                  <img
                    src={`/api/admin/ops/payments/${payment.id}/proof`}
                    alt="Uploaded payment proof"
                    className="max-h-96 w-full rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] object-contain"
                  />
                )
              ) : (
                <p className="py-12 text-center text-xs text-[#64748B]">
                  No receipt file attached.
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Approve Confirmation Modal */}
      {approveModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#29384C]/35 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-2xl border border-[#E3EAF2] bg-white p-6 shadow-2xl">
            <h3 className="text-base font-bold text-[#29384C]">
              Confirm Payment Approval
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
              Are you sure you have verified this payment and want to approve the
              booking?
            </p>
            <textarea
              rows={2}
              value={adminRemarks}
              onChange={(e) => setAdminRemarks(e.target.value)}
              placeholder="Optional verification remarks..."
              className="mt-3 w-full rounded-xl border border-[#E3EAF2] p-3 text-xs"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setApproveModalOpen(false)}
                className="cursor-pointer rounded-xl border border-[#E3EAF2] px-4 py-2 text-xs font-semibold text-[#64748B]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleApprove()}
                className="cursor-pointer rounded-xl bg-[#15803D] px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {busy ? 'Approving...' : 'Confirm & Approve'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Reject Confirmation Modal */}
      {rejectModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#29384C]/35 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={handleReject}
            className="w-full max-w-md rounded-2xl border border-[#E3EAF2] bg-white p-6 shadow-2xl"
          >
            <h3 className="text-base font-bold text-[#29384C]">
              Reject Payment Request
            </h3>
            <p className="mt-1 text-xs text-[#64748B]">
              Enter the reason for rejection. The student will be notified and
              the temporary cabin hold will be released.
            </p>
            <textarea
              required
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Rejection reason (required)..."
              className="mt-3 w-full rounded-xl border border-[#E3EAF2] p-3 text-xs"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModalOpen(false)}
                className="cursor-pointer rounded-xl border border-[#E3EAF2] px-4 py-2 text-xs font-semibold text-[#64748B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !rejectReason.trim()}
                className="cursor-pointer rounded-xl bg-[#DC2626] px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {busy ? 'Rejecting...' : 'Confirm Rejection'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Fullscreen Proof Modal */}
      {proofPreviewOpen && payment ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#29384C]/45 p-4 backdrop-blur-[2px]">
          <div className="relative w-full max-w-3xl rounded-2xl bg-white p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between border-b border-[#E3EAF2] pb-2">
              <h3 className="text-sm font-bold text-[#29384C]">
                Payment Proof Preview
              </h3>
              <button
                type="button"
                onClick={() => setProofPreviewOpen(false)}
                className="cursor-pointer rounded-lg p-1 text-[#64748B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={`/api/admin/ops/payments/${payment.id}/proof`}
              alt="Payment proof"
              className="max-h-[75vh] w-full rounded-xl object-contain"
            />
          </div>
        </div>
      ) : null}
    </DashboardLayout>
  );
}
