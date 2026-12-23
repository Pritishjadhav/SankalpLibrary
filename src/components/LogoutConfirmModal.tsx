import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { LogOut, X } from 'lucide-react';

interface LogoutConfirmModalProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  loading?: boolean;
}

export function LogoutConfirmModal({
  open,
  onCancel,
  onConfirm,
  loading = false,
}: LogoutConfirmModalProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onCancel}
            className="fixed inset-0 bg-[#29384C]/30 backdrop-blur-[2px]"
          />

          <motion.div
            initial={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 0, scale: 0.96, y: 8 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: 8 }
            }
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-sm rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6 shadow-[0_20px_50px_rgba(41,56,76,0.16)]"
          >
            <div className="flex items-start justify-between gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEE2E2] text-[#DC2626]">
                <LogOut className="h-5 w-5" aria-hidden="true" />
              </span>
              <button
                type="button"
                onClick={onCancel}
                aria-label="Close confirmation"
                className="cursor-pointer rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F8FF] hover:text-[#29384C]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <h2
              id="logout-modal-title"
              className="mt-4 text-lg font-semibold text-[#29384C]"
            >
              Are you sure you want to log out?
            </h2>
            <p className="mt-1.5 text-sm text-[#64748B]">
              Your current session will be ended securely.
            </p>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onCancel}
                disabled={loading}
                className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#29384C] transition-colors hover:bg-[#F4F8FF]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onConfirm}
                disabled={loading}
                className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl bg-[#DC2626] px-4 py-2 text-sm font-semibold text-[#FFFFFF] transition-colors hover:bg-[#B91C1C] disabled:opacity-70"
              >
                {loading ? 'Logging out...' : 'Yes, Logout'}
              </button>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
