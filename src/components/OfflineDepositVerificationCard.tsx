import { useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../services/apiClient';

interface OfflineDepositVerificationCardProps {
  bookingId: string;
  bookingCode?: string;
  bookingStatus?: string;
  studentName?: string;
  studentRegId?: string | null;
  hallName?: string;
  cabinNumber?: string;
  planName?: string;
  startDate?: string;
  endDate?: string;
  membershipAmountPaise?: number;
  admissionType?: string;
  depositVerificationStatus?: string;
  verifiedDepositPaise?: number;
  configuredDepositPaise?: number;
  depositPaidMethod?: string | null;
  depositPaidDate?: string | null;
  depositVerificationNote?: string | null;
  onUpdated: () => void;
}

export function OfflineDepositVerificationCard({
  bookingId,
  bookingCode,
  bookingStatus,
  studentName,
  studentRegId,
  hallName,
  cabinNumber,
  planName,
  startDate,
  endDate,
  membershipAmountPaise = 0,
  admissionType = 'NEW_ADMISSION',
  depositVerificationStatus = 'NOT_APPLICABLE',
  verifiedDepositPaise = 0,
  configuredDepositPaise = 100000,
  depositPaidMethod,
  depositPaidDate,
  depositVerificationNote,
  onUpdated,
}: OfflineDepositVerificationCardProps) {
  const isOld = admissionType === 'OLD_ADMISSION';
  const [selectedDecision, setSelectedDecision] = useState<
    'VERIFIED' | 'REJECTED' | 'EXEMPTED' | null
  >(
    depositVerificationStatus === 'VERIFIED'
      ? 'VERIFIED'
      : depositVerificationStatus === 'EXEMPTED'
        ? 'EXEMPTED'
        : depositVerificationStatus === 'REJECTED'
          ? 'REJECTED'
          : null,
  );
  const [amountRupees, setAmountRupees] = useState(
    depositVerificationStatus === 'EXEMPTED'
      ? '0'
      : verifiedDepositPaise > 0
        ? String(verifiedDepositPaise / 100)
        : String(Math.round((configuredDepositPaise ?? 100000) / 100)),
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
  const [confirmSeatOpen, setConfirmSeatOpen] = useState(false);
  const [confirmOverrideVerified, setConfirmOverrideVerified] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Manual previous-deposit verification is only for Old Admission students
  if (!isOld) {
    return null;
  }

  const parseDepositAmountPaise = (): number | null => {
    const trimmed = amountRupees.trim();
    if (trimmed === '') return null;
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num < 0) return null;
    return Math.round(num * 100);
  };

  const parsedDepositPaise = parseDepositAmountPaise();
  const isZeroDeposit = parsedDepositPaise === 0;
  const isAlreadyConfirmed = bookingStatus === 'CONFIRMED';

  const handleVerifyAlreadyPaid = async () => {
    if (busy) return;
    if (parsedDepositPaise === null) {
      setFeedback({
        type: 'error',
        text: 'Please enter a valid non-negative deposit amount (₹0 or greater).',
      });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ success: boolean; message: string }>(
        `/api/admin/ops/bookings/${bookingId}/verify-deposit`,
        {
          method: 'POST',
          body: JSON.stringify({
            status: 'VERIFIED',
            amountPaise: parsedDepositPaise,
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
            : 'Unable to verify deposit.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleInformStudent = async () => {
    if (busy) return;
    if (parsedDepositPaise === null) {
      setFeedback({
        type: 'error',
        text: 'Please enter a valid refundable deposit amount (₹0 or greater).',
      });
      return;
    }
    if (
      depositVerificationStatus === 'VERIFIED' &&
      !confirmOverrideVerified
    ) {
      setFeedback({
        type: 'error',
        text: 'Please confirm changing an already verified deposit status.',
      });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ success: boolean; message: string }>(
        `/api/admin/ops/bookings/${bookingId}/verify-deposit`,
        {
          method: 'POST',
          body: JSON.stringify({
            status: parsedDepositPaise === 0 ? 'EXEMPTED' : 'REJECTED',
            amountPaise: parsedDepositPaise,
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
            : 'Unable to notify student.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleOpenConfirmSeat = () => {
    if (parsedDepositPaise === null) {
      setFeedback({
        type: 'error',
        text: 'Please enter a valid refundable deposit amount (₹0 or greater).',
      });
      return;
    }
    setFeedback(null);
    setConfirmSeatOpen(true);
  };

  const handleConfirmSeat = async () => {
    if (busy || parsedDepositPaise === null) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ success: boolean; message: string }>(
        `/api/admin/ops/bookings/${bookingId}/confirm-seat`,
        {
          method: 'POST',
          body: JSON.stringify({
            amountPaise:
              selectedDecision === 'EXEMPTED' ? 0 : parsedDepositPaise,
            decision: selectedDecision ?? undefined,
            remarks: remarks.trim() || undefined,
          }),
        },
      );
      setConfirmSeatOpen(false);
      setFeedback({ type: 'success', text: res.message });
      onUpdated();
    } catch (err) {
      setConfirmSeatOpen(false);
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to confirm seat.',
      });
    } finally {
      setBusy(false);
    }
  };

  const statusLabel =
    depositVerificationStatus === 'VERIFIED'
      ? 'Already Paid'
      : depositVerificationStatus === 'EXEMPTED'
        ? 'Exempted (₹0)'
        : depositVerificationStatus === 'REJECTED'
          ? 'Deposit Not Paid'
          : 'Pending Verification';

  return (
    <>
      <div className="rounded-2xl border border-[#E3EAF2] bg-[#FFFFFF] p-5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold text-[#64748B] uppercase">
              Previous Refundable Deposit Verification
            </p>
            <p className="mt-1 text-sm font-bold text-[#29384C]">
              Admission Type: Old Admission
            </p>
          </div>

          <span
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold ${
              depositVerificationStatus === 'VERIFIED' ||
              depositVerificationStatus === 'EXEMPTED'
                ? 'bg-[#ECFDF5] text-[#059669]'
                : depositVerificationStatus === 'REJECTED'
                  ? 'bg-[#FEF2F2] text-[#DC2626]'
                  : 'bg-[#FFFBEB] text-[#D97706]'
            }`}
          >
            {statusLabel}
          </span>
        </div>

        <dl className="mt-3 grid gap-2 rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] p-3 sm:grid-cols-2">
          <div>
            <dt className="text-[#64748B]">Previous Refundable Deposit Status</dt>
            <dd className="mt-0.5 font-semibold text-[#29384C]">{statusLabel}</dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Configured Refundable Deposit</dt>
            <dd className="mt-0.5 font-semibold text-[#29384C]">
              ₹{((configuredDepositPaise ?? 100000) / 100).toLocaleString('en-IN')}
            </dd>
          </div>
        </dl>

        <div className="mt-4 space-y-3 border-t border-[#E3EAF2] pt-4">
          {depositVerificationStatus === 'EXEMPTED' ? (
            <div className="flex items-start gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-[#065F46]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                Refundable deposit is marked <strong>Exempted (₹0)</strong>. No
                deposit payment is required from this student.
              </p>
            </div>
          ) : depositVerificationStatus !== 'VERIFIED' ? (
            <div className="flex items-start gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-[#92400E]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                {depositVerificationStatus === 'REJECTED'
                  ? 'Previous deposit was marked Not Paid. You can inform the student or confirm the seat while keeping the deposit pending (or set ₹0 to exempt).'
                  : 'Select whether the student’s previous offline refundable deposit was already paid or not paid.'}
              </p>
            </div>
          ) : (
            <div className="flex items-start gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-[#065F46]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                Deposit verified as <strong>Already Paid</strong> (₹
                {(
                  (verifiedDepositPaise || configuredDepositPaise || 100000) / 100
                ).toLocaleString('en-IN')}
                ). Preserved on the student&apos;s account for future bookings and
                renewals.
              </p>
            </div>
          )}

          {feedback ? (
            <div
              role="status"
              className={`rounded-xl border p-3 font-medium ${
                feedback.type === 'success'
                  ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                  : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
              }`}
            >
              {feedback.text}
            </div>
          ) : null}

          <div className="grid gap-2.5 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => setSelectedDecision('VERIFIED')}
              className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                selectedDecision === 'VERIFIED'
                  ? 'border-[#059669] bg-[#ECFDF5] text-[#059669]'
                  : 'border-[#E3EAF2] bg-white text-[#29384C] hover:border-[#059669]/50'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Deposit Already Paid</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedDecision('REJECTED')}
              className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                selectedDecision === 'REJECTED'
                  ? 'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]'
                  : 'border-[#E3EAF2] bg-white text-[#29384C] hover:border-[#DC2626]/50'
              }`}
            >
              <XCircle className="h-4 w-4 shrink-0" />
              <span>Deposit Not Paid</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedDecision('EXEMPTED');
                setAmountRupees('0');
              }}
              className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                selectedDecision === 'EXEMPTED'
                  ? 'border-[#477BC4] bg-[#E8F1FC] text-[#1E4E8C]'
                  : 'border-[#E3EAF2] bg-white text-[#29384C] hover:border-[#477BC4]/50'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Deposit Not Required</span>
            </button>
          </div>

          {selectedDecision === 'VERIFIED' ? (
            <div className="space-y-3 rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] p-3.5">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold text-[#29384C]">
                    Verified Deposit Amount (₹)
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
                    Original Payment Date (Optional)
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
                  Remarks (Optional)
                </label>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="e.g. Verified against offline register #142"
                  className="w-full rounded-xl border border-[#E3EAF2] bg-white px-3 py-2 text-xs text-[#29384C]"
                />
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleVerifyAlreadyPaid()}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-[#047857] disabled:opacity-50"
                >
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  <span>Confirm Deposit Already Paid</span>
                </button>

                {!isAlreadyConfirmed ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleOpenConfirmSeat}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Confirm Seat</span>
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {selectedDecision === 'EXEMPTED' ? (
            <div className="space-y-3 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF]/60 p-3.5">
              <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2 text-[11px] font-medium text-[#065F46]">
                Required Refundable Deposit: <strong>₹0</strong> (Deposit Not
                Required / Exempted). No deposit payment will be collected or
                requested from this student.
              </div>

              <div>
                <label
                  htmlFor="exempt-deposit-remarks"
                  className="mb-1 block font-semibold text-[#29384C]"
                >
                  Admin Remarks (Optional)
                </label>
                <input
                  id="exempt-deposit-remarks"
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="e.g. Deposit exempted by administration"
                  className="w-full rounded-xl border border-[#E3EAF2] bg-white px-3 py-2 text-xs text-[#29384C]"
                />
              </div>

              {depositVerificationStatus === 'VERIFIED' ? (
                <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-[#FECACA] bg-white p-2.5 text-[11px] text-[#991B1B]">
                  <input
                    type="checkbox"
                    checked={confirmOverrideVerified}
                    onChange={(e) =>
                      setConfirmOverrideVerified(e.target.checked)
                    }
                    className="mt-0.5 h-3.5 w-3.5 accent-[#DC2626]"
                  />
                  <span>
                    Confirm updating an already verified deposit status.
                  </span>
                </label>
              ) : null}

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleInformStudent()}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#477BC4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3A68A9] disabled:opacity-50"
                >
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  <span>Save Deposit Not Required</span>
                </button>

                {!isAlreadyConfirmed ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleOpenConfirmSeat}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Confirm Seat</span>
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {selectedDecision === 'REJECTED' ? (
            <div className="space-y-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2]/60 p-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="required-deposit-amount"
                    className="mb-1 block font-semibold text-[#29384C]"
                  >
                    Required Deposit Amount (₹)
                  </label>
                  <input
                    id="required-deposit-amount"
                    type="number"
                    min={0}
                    step="1"
                    value={amountRupees}
                    onChange={(e) => setAmountRupees(e.target.value)}
                    placeholder="Enter 0 to exempt or custom amount"
                    className="w-full rounded-xl border border-[#E3EAF2] bg-white px-3 py-2 text-xs text-[#29384C]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="deposit-remarks-student"
                    className="mb-1 block font-semibold text-[#29384C]"
                  >
                    Remarks for Student (Optional)
                  </label>
                  <input
                    id="deposit-remarks-student"
                    type="text"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="e.g. No previous deposit record found"
                    className="w-full rounded-xl border border-[#E3EAF2] bg-white px-3 py-2 text-xs text-[#29384C]"
                  />
                </div>
              </div>

              {parsedDepositPaise !== null ? (
                <p
                  className={`rounded-xl border px-3 py-2 text-[11px] font-medium ${
                    isZeroDeposit
                      ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                      : 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                  }`}
                >
                  {isZeroDeposit
                    ? 'Refundable deposit exempted. No additional deposit payment is required.'
                    : 'The seat can be confirmed while the refundable deposit remains pending.'}
                </p>
              ) : null}

              {depositVerificationStatus === 'VERIFIED' ? (
                <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-[#FECACA] bg-white p-2.5 text-[11px] text-[#991B1B]">
                  <input
                    type="checkbox"
                    checked={confirmOverrideVerified}
                    onChange={(e) =>
                      setConfirmOverrideVerified(e.target.checked)
                    }
                    className="mt-0.5 h-3.5 w-3.5 accent-[#DC2626]"
                  />
                  <span>
                    Confirm updating an already verified deposit status.
                  </span>
                </label>
              ) : null}

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleInformStudent()}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#D97706] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B45309] disabled:opacity-50"
                >
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Bell className="h-3.5 w-3.5" />
                  )}
                  <span>Inform Student</span>
                </button>

                {!isAlreadyConfirmed ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleOpenConfirmSeat}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Confirm Seat</span>
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {confirmSeatOpen && parsedDepositPaise !== null ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-seat-deposit-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E3EAF2] bg-white p-6 text-xs shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="confirm-seat-deposit-title"
                  className="text-base font-bold text-[#29384C]"
                >
                  Confirm Seat Allocation
                </h3>
                {bookingCode ? (
                  <p className="text-[11px] font-semibold text-[#477BC4]">
                    {bookingCode}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setConfirmSeatOpen(false)}
                className="cursor-pointer rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9]"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] p-3.5">
              <div>
                <dt className="text-[#64748B]">Student Name</dt>
                <dd className="font-semibold text-[#29384C]">
                  {studentName || '-'}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Student ID</dt>
                <dd className="font-semibold text-[#477BC4]">
                  {studentRegId || '-'}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Hall &amp; Cabin</dt>
                <dd className="font-semibold text-[#29384C]">
                  {hallName || '-'} — {cabinNumber || '-'}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Membership Plan</dt>
                <dd className="font-semibold text-[#29384C]">
                  {planName || '-'}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Start Date</dt>
                <dd className="font-semibold text-[#29384C]">
                  {startDate ? startDate.slice(0, 10) : '-'}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Expiry Date</dt>
                <dd className="font-semibold text-[#29384C]">
                  {endDate ? endDate.slice(0, 10) : '-'}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Membership Payment</dt>
                <dd className="font-bold text-[#29384C]">
                  ₹{(membershipAmountPaise / 100).toLocaleString('en-IN')}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Required Deposit</dt>
                <dd className="font-bold text-[#29384C]">
                  ₹{(parsedDepositPaise / 100).toLocaleString('en-IN')}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Outstanding Deposit</dt>
                <dd className="font-bold text-[#29384C]">
                  ₹{(parsedDepositPaise / 100).toLocaleString('en-IN')}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Admin Remarks</dt>
                <dd className="font-medium text-[#29384C]">
                  {remarks.trim() || 'None'}
                </dd>
              </div>
            </dl>

            <p className="mt-3 text-xs leading-relaxed text-[#475569]">
              {isZeroDeposit
                ? 'The refundable deposit has been set to ₹0. Do you want to confirm the seat without collecting a refundable deposit?'
                : "The student's refundable deposit is still unpaid. Do you want to confirm the seat and allow the student to pay the deposit later?"}
            </p>

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmSeatOpen(false)}
                className="cursor-pointer rounded-xl border border-[#E3EAF2] bg-white px-4 py-2 text-xs font-semibold text-[#29384C] hover:bg-[#F8FAFC]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmSeat()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                <span>Confirm Seat</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
