import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  Loader2,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { apiFetch } from '../services/apiClient';

interface DeletePreview {
  id: string;
  fullName: string;
  studentRegId: string | null;
  email: string;
  photoUrl: string | null;
  allocatedHall: string | null;
  allocatedCabin: string | null;
  bookingStatus: string | null;
  activeMembershipStatus: string;
  pendingPaymentsCount: number;
  pendingPaymentsPaise: number;
  heldDepositsPaise: number;
  canDelete?: boolean;
  blockingReasons?: string[];
}

interface DeleteStudentModalProps {
  studentId: string | null;
  onClose: () => void;
  onDeleted: (message: string) => void;
}

function formatInr(paise: number): string {
  return `₹${Math.round(paise / 100).toLocaleString('en-IN')}`;
}

export function DeleteStudentModal({
  studentId,
  onClose,
  onDeleted,
}: DeleteStudentModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const [preview, setPreview] = useState<DeletePreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!studentId) {
      setPreview(null);
      setConfirmation('');
      setReason('');
      setError('');
      return;
    }

    let active = true;
    setLoadingPreview(true);
    setError('');
    setConfirmation('');
    setReason('');

    apiFetch<{ success: boolean; preview: DeletePreview }>(
      `/api/admin/students/${studentId}/delete-preview`,
    )
      .then((res) => {
        if (active) setPreview(res.preview);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load student details.',
          );
        }
      })
      .finally(() => {
        if (active) setLoadingPreview(false);
      });

    return () => {
      active = false;
    };
  }, [studentId]);

  useEffect(() => {
    if (!studentId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [studentId, submitting, onClose]);

  const handleConfirmDelete = async () => {
    if (!studentId || confirmation.trim() !== 'DELETE' || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await apiFetch<{ success: boolean; message: string }>(
        `/api/admin/students/${studentId}`,
        {
          method: 'DELETE',
          body: JSON.stringify({
            confirmation: confirmation.trim(),
            reason: reason.trim() || undefined,
          }),
        },
      );
      onDeleted(res.message);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to delete student account.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {studentId ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-student-modal-title"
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
                  <Trash2 className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <h2
                  id="delete-student-modal-title"
                  className="text-base font-bold text-[#991B1B]"
                >
                  Delete Student Account
                </h2>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                aria-label="Close delete confirmation"
                className="cursor-pointer rounded-xl p-1.5 text-[#64748B] hover:bg-white hover:text-[#29384C] disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="space-y-4 overflow-y-auto p-5 text-xs">
              {loadingPreview ? (
                <div className="flex items-center justify-center py-10 text-[#64748B]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#DC2626]" />
                  Loading student record summary...
                </div>
              ) : preview ? (
                <>
                  {/* Student Summary Card */}
                  <div className="flex items-center gap-3.5 rounded-2xl border border-[#E3EAF2] bg-[#FAFBFD] p-3.5">
                    {preview.photoUrl ? (
                      <img
                        src={preview.photoUrl}
                        alt={preview.fullName}
                        className="h-14 w-14 shrink-0 rounded-full border border-[#E3EAF2] object-cover"
                      />
                    ) : (
                      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-[#E3EAF2] bg-[#F4F8FF] text-[#477BC4]">
                        <User className="h-6 w-6" />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[#29384C]">
                        {preview.fullName}
                      </p>
                      <p className="tabular-nums-jakarta font-semibold text-[#477BC4]">
                        {preview.studentRegId || 'No Student ID'}
                      </p>
                      <p className="truncate text-[#64748B]">{preview.email}</p>
                    </div>
                  </div>

                  {/* Allocation & Financial Summary */}
                  <dl className="grid grid-cols-2 gap-2.5 rounded-2xl border border-[#E3EAF2] bg-[#FFFFFF] p-3.5">
                    <div>
                      <dt className="text-[#64748B]">Allocated Hall &amp; Cabin</dt>
                      <dd className="mt-0.5 font-semibold text-[#29384C]">
                        {preview.allocatedHall && preview.allocatedCabin
                          ? `${preview.allocatedHall} • ${preview.allocatedCabin}`
                          : 'None'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Membership Status</dt>
                      <dd className="mt-0.5 font-semibold text-[#29384C]">
                        {preview.activeMembershipStatus}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Pending Payments</dt>
                      <dd className="tabular-nums-jakarta mt-0.5 font-semibold text-[#B45309]">
                        {preview.pendingPaymentsCount > 0
                          ? `${preview.pendingPaymentsCount} (${formatInr(preview.pendingPaymentsPaise)})`
                          : 'None'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Refundable Deposits</dt>
                      <dd className="tabular-nums-jakarta mt-0.5 font-semibold text-[#29384C]">
                        {preview.heldDepositsPaise > 0
                          ? formatInr(preview.heldDepositsPaise)
                          : 'None'}
                      </dd>
                    </div>
                  </dl>
                </>
              ) : null}

              {/* Warning Banner */}
              <div className="flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-[#991B1B]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
                <p className="leading-relaxed font-medium">
                  Deleting this student account will immediately revoke their
                  login access. The student must register again before logging
                  in. Historical payment and deposit records will be preserved.
                </p>
              </div>

              {preview?.blockingReasons && preview.blockingReasons.length > 0 ? (
                <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5 text-xs text-[#92400E]">
                  <p className="font-bold">
                    Resolve the following before deleting this account:
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4">
                    {preview.blockingReasons.map((reasonItem) => (
                      <li key={reasonItem}>{reasonItem}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {/* Reason + DELETE Confirmation */}
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block font-semibold text-[#29384C]">
                    Deletion Reason (Optional)
                  </label>
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. Student discontinued / duplicate account"
                    className="w-full rounded-xl border border-[#E3EAF2] bg-white px-3 py-2 text-xs text-[#29384C] focus:border-[#477BC4] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-[#29384C]">
                    Type <span className="font-bold text-[#DC2626]">DELETE</span>{' '}
                    to confirm
                  </label>
                  <input
                    type="text"
                    value={confirmation}
                    onChange={(e) => setConfirmation(e.target.value)}
                    placeholder="DELETE"
                    autoComplete="off"
                    className="w-full rounded-xl border border-[#FECACA] bg-white px-3 py-2 text-xs font-semibold text-[#29384C] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>
              </div>

              {error ? (
                <div
                  role="alert"
                  className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs font-medium text-[#B91C1C]"
                >
                  {error}
                </div>
              ) : null}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2.5 border-t border-[#E3EAF2] bg-[#FAFBFD] px-5 py-3.5">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="cursor-pointer rounded-xl border border-[#E3EAF2] bg-white px-4 py-2 text-xs font-semibold text-[#64748B] hover:bg-[#F4F8FF] disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  loadingPreview ||
                  submitting ||
                  preview?.canDelete === false ||
                  confirmation.trim() !== 'DELETE'
                }
                onClick={() => void handleConfirmDelete()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#DC2626] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#B91C1C] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                <span>Delete Student</span>
              </button>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
