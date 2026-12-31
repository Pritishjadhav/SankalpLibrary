import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2 } from 'lucide-react';

export interface ProfileModalState {
  type: 'success' | 'error';
  title: string;
  message: string;
  details?: string[];
}

interface ProfileStatusModalProps {
  modal: ProfileModalState | null;
  onClose: () => void;
}

/**
 * Centered viewport modal for Student Profile validation/upload errors and
 * confirmed save success without altering the user's scroll position.
 */
export function ProfileStatusModal({
  modal,
  onClose,
}: ProfileStatusModalProps) {
  const okButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!modal) return;
    okButtonRef.current?.focus({ preventScroll: true });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modal, onClose]);

  const isSuccess = modal?.type === 'success';

  return (
    <AnimatePresence>
      {modal ? (
        <motion.div
          key="profile-status-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4 backdrop-blur-sm"
        >
          <motion.div
            key="profile-status-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-status-modal-title"
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[22px] border border-[#E3EAF2] bg-[#FFFFFF] p-6 shadow-[0_24px_60px_rgba(15,23,42,0.18)] sm:p-7"
          >
            <div className="flex flex-col items-center text-center">
              <div
                className={
                  isSuccess
                    ? 'flex h-14 w-14 items-center justify-center rounded-full bg-[#ECFDF5] text-[#059669] ring-8 ring-[#ECFDF5]/60'
                    : 'flex h-14 w-14 items-center justify-center rounded-full bg-[#FEF2F2] text-[#DC2626] ring-8 ring-[#FEF2F2]/60'
                }
              >
                {isSuccess ? (
                  <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
                ) : (
                  <AlertCircle className="h-7 w-7" aria-hidden="true" />
                )}
              </div>

              <h2
                id="profile-status-modal-title"
                className="mt-4 text-lg font-bold text-[#29384C] sm:text-xl"
              >
                {modal.title}
              </h2>

              <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                {modal.message}
              </p>
            </div>

            {modal.details && modal.details.length > 0 ? (
              <div className="mt-4 max-h-48 overflow-y-auto rounded-xl border border-[#FECACA] bg-[#FEF2F2]/70 p-3.5 text-left">
                <ul className="list-disc space-y-1.5 pl-4 text-xs font-medium text-[#991B1B]">
                  {modal.details.map((item, idx) => (
                    <li key={`${idx}-${item}`}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="mt-6 flex justify-center">
              <button
                ref={okButtonRef}
                type="button"
                onClick={onClose}
                className={
                  isSuccess
                    ? 'inline-flex min-h-11 min-w-[120px] cursor-pointer items-center justify-center rounded-xl bg-[#059669] px-6 py-2.5 text-sm font-semibold text-[#FFFFFF] shadow-[0_8px_20px_rgba(5,150,105,0.22)] transition-colors hover:bg-[#047857] focus:outline-none focus:ring-3 focus:ring-[#059669]/30'
                    : 'inline-flex min-h-11 min-w-[120px] cursor-pointer items-center justify-center rounded-xl bg-[#DC2626] px-6 py-2.5 text-sm font-semibold text-[#FFFFFF] shadow-[0_8px_20px_rgba(220,38,38,0.22)] transition-colors hover:bg-[#B91C1C] focus:outline-none focus:ring-3 focus:ring-[#DC2626]/30'
                }
              >
                OK
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
