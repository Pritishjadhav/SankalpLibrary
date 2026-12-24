import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../services/apiClient';

export interface CancellationTarget {
  bookingId: string;
  bookingCode: string;
  hallNumber: string;
  hallName: string;
  cabinNumber: string;
  planName: string;
  startDate: string;
  endDate: string;
}

interface RequestCancellationModalProps {
  target: CancellationTarget | null;
  onClose: () => void;
  onSubmitted: (message: string) => void;
}

function formatIstDate(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

export function RequestCancellationModal({
  target,
  onClose,
  onSubmitted,
}: RequestCancellationModalProps) {
  const { user } = useAuth();
  const prefersReducedMotion = useReducedMotion();
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (!target) {
      setReason('');
      setError('');
      setSuccessMsg('');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [target, submitting, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target || submitting) return;
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      setError(
        'Please enter a clear cancellation reason (at least 5 characters).',
      );
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await apiFetch<{ success: boolean; message: string }>(
        `/api/booking/${target.bookingId}/cancellation-request`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: trimmed }),
        },
      );
      setSuccessMsg(res.message);
      onSubmitted(res.message);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to submit cancellation request.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {target ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="request-cancellation-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => !submitting && onClose()}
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
            transition={{ duration: 0.18 }}
            className="relative z-10 flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-[22px] border border-[#FECACA] bg-[#FFFFFF] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#FEE2E2] bg-[#FEF2F2]/75 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FEE2E2] text-[#DC2626]">
                  <XCircle className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div>
                  <h2
                    id="request-cancellation-title"
                    className="text-base font-bold text-[#991B1B]"
                  >
                    Request Seat Cancellation
                  </h2>
                  <p className="text-[11px] text-[#B91C1C]">
                    Booking ID: {target.bookingCode}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                aria-label="Close modal"
                className="cursor-pointer rounded-xl p-1.5 text-[#64748B] hover:bg-white hover:text-[#29384C] disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="flex flex-col overflow-hidden"
            >
              <div className="space-y-4 overflow-y-auto p-5 text-xs">
                <dl className="grid grid-cols-2 gap-3 rounded-2xl border border-[#E3EAF2] bg-[#FAFBFD] p-4">
                  <div>
                    <dt className="text-[#64748B]">Student Name</dt>
                    <dd className="mt-0.5 font-semibold text-[#29384C]">
                      {user?.fullName || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Student ID</dt>
                    <dd className="tabular-nums-jakarta mt-0.5 font-semibold text-[#477BC4]">
                      {user?.studentRegId || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Allocated Hall</dt>
                    <dd className="mt-0.5 font-semibold text-[#29384C]">
                      {target.hallNumber} ({target.hallName})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Allocated Cabin</dt>
                    <dd className="tabular-nums-jakarta mt-0.5 font-bold text-[#477BC4]">
                      {target.cabinNumber}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Membership Plan</dt>
                    <dd className="mt-0.5 font-semibold text-[#29384C]">
                      {target.planName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Membership Period</dt>
                    <dd className="mt-0.5 font-semibold text-[#29384C]">
                      {formatIstDate(target.startDate)} –{' '}
                      {formatIstDate(target.endDate)}
                    </dd>
                  </div>
                </dl>

                {successMsg ? (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] p-3.5 text-xs font-medium text-[#15803D]"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{successMsg}</span>
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="cancellation-reason-input"
                      className="mb-1.5 block font-semibold text-[#29384C]"
                    >
                      Cancellation Reason{' '}
                      <span className="text-[#DC2626]">*</span>
                    </label>
                    <textarea
                      id="cancellation-reason-input"
                      rows={3}
                      required
                      minLength={5}
                      maxLength={500}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Please explain why you want to cancel your seat allocation..."
                      className="w-full rounded-xl border border-[#E3EAF2] bg-white px-3.5 py-2.5 text-xs text-[#29384C] focus:border-[#477BC4] focus:outline-none"
                    />
                    <p className="mt-1 text-[11px] text-[#64748B]">
                      Your seat and membership remain active until an
                      administrator reviews and approves your request.
                    </p>
                  </div>
                )}

                {error ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs font-medium text-[#B91C1C]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                ) : null}
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-[#E3EAF2] bg-[#FAFBFD] px-5 py-3.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onClose}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-white px-4 py-2 text-xs font-semibold text-[#64748B] hover:bg-[#F4F8FF] disabled:opacity-40"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>{successMsg ? 'Close' : 'Go Back'}</span>
                </button>
                {!successMsg ? (
                  <button
                    type="submit"
                    disabled={submitting || reason.trim().length < 5}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#DC2626] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#B91C1C] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {submitting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5" />
                    )}
                    <span>Submit Cancellation Request</span>
                  </button>
                ) : null}
              </div>
            </form>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
