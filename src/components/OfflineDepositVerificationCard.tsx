import { useState } from 'react';
import { CheckCircle2, Loader2, ShieldAlert, XCircle } from 'lucide-react';
import { apiFetch } from '../services/apiClient';

interface OfflineDepositVerificationCardProps {
  bookingId: string;
  admissionType?: string;
  depositVerificationStatus?: string;
  verifiedDepositPaise?: number;
  depositPaidMethod?: string | null;
  depositPaidDate?: string | null;
  depositVerificationNote?: string | null;
  onUpdated: () => void;
}

export function OfflineDepositVerificationCard({
  bookingId,
  admissionType = 'NEW_ADMISSION',
  depositVerificationStatus = 'NOT_APPLICABLE',
  verifiedDepositPaise = 0,
  depositPaidMethod,
  depositPaidDate,
  depositVerificationNote,
  onUpdated,
}: OfflineDepositVerificationCardProps) {
  const [amountRupees, setAmountRupees] = useState(
    verifiedDepositPaise > 0 ? String(verifiedDepositPaise / 100) : '1000',
  );
  const [paymentDate, setPaymentDate] = useState(
    depositPaidDate ? depositPaidDate.slice(0, 10) : '',
  );
  const [paymentMethod, setPaymentMethod] = useState<
    'CASH' | 'UPI_QR' | 'BANK_TRANSFER' | 'OTHER'
  >(
    (depositPaidMethod as 'CASH' | 'UPI_QR' | 'BANK_TRANSFER' | 'OTHER') ||
      'CASH',
  );
  const [remarks, setRemarks] = useState(depositVerificationNote || '');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const isOld = admissionType === 'OLD_ADMISSION';

  const handleAction = async (status: 'VERIFIED' | 'REJECTED') => {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const parsedAmount = Math.round(Number(amountRupees || '0') * 100);
      const res = await apiFetch<{ success: boolean; message: string }>(
        `/api/admin/ops/bookings/${bookingId}/verify-deposit`,
        {
          method: 'POST',
          body: JSON.stringify({
            status,
            amountPaise: parsedAmount > 0 ? parsedAmount : undefined,
            paymentDate: paymentDate || undefined,
            paymentMethod,
            remarks: remarks.trim() || undefined,
          }),
        },
      );
      setFeedback({ type: 'success', text: res.message });
      onUpdated();
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to update deposit verification.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#E3EAF2] bg-[#FFFFFF] p-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold text-[#64748B] uppercase">
            Admission &amp; Deposit Verification
          </p>
          <p className="mt-1 text-sm font-bold text-[#29384C]">
            {isOld ? 'Old Admission (Existing Student)' : 'New Admission'}
          </p>
        </div>

        {isOld ? (
          <span
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold ${
              depositVerificationStatus === 'VERIFIED'
                ? 'bg-[#ECFDF5] text-[#059669]'
                : depositVerificationStatus === 'REJECTED'
                  ? 'bg-[#FEF2F2] text-[#DC2626]'
                  : 'bg-[#FFFBEB] text-[#D97706]'
            }`}
          >
            {depositVerificationStatus === 'VERIFIED'
              ? 'Deposit Verified'
              : depositVerificationStatus === 'REJECTED'
                ? 'Deposit Rejected'
                : 'Deposit Verification Pending'}
          </span>
        ) : null}
      </div>

      {isOld ? (
        <div className="mt-4 space-y-3 border-t border-[#E3EAF2] pt-4">
          {depositVerificationStatus !== 'VERIFIED' ? (
            <div className="flex items-start gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-[#92400E]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                Old Admission bookings cannot be confirmed until the student&apos;s
                previous offline refundable deposit is verified below.
              </p>
            </div>
          ) : null}

          {feedback ? (
            <div
              className={`rounded-xl border p-3 font-medium ${
                feedback.type === 'success'
                  ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                  : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
              }`}
            >
              {feedback.text}
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-semibold text-[#29384C]">
                Deposit Amount (₹)
              </label>
              <input
                type="number"
                min={0}
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                className="w-full rounded-xl border border-[#E3EAF2] bg-white px-3 py-2 text-xs text-[#29384C]"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-[#29384C]">
                Paid Date (Optional)
              </label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full rounded-xl border border-[#E3EAF2] bg-white px-3 py-2 text-xs text-[#29384C]"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-[#29384C]">
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(
                    e.target.value as
                      | 'CASH'
                      | 'UPI_QR'
                      | 'BANK_TRANSFER'
                      | 'OTHER',
                  )
                }
                className="w-full rounded-xl border border-[#E3EAF2] bg-white px-3 py-2 text-xs text-[#29384C]"
              >
                <option value="CASH">Cash</option>
                <option value="UPI_QR">UPI / QR</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-[#29384C]">
              Admin Verification Remarks
            </label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. Verified against offline register #142"
              className="w-full rounded-xl border border-[#E3EAF2] bg-white px-3 py-2 text-xs text-[#29384C]"
            />
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleAction('VERIFIED')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-[#047857] disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              <span>Verify Previous Deposit</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleAction('REJECTED')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2 text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2] disabled:opacity-50"
            >
              <XCircle className="h-3.5 w-3.5" />
              <span>Reject &amp; Request Deposit</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
