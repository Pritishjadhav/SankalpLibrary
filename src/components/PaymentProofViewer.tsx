import { useEffect, useState } from 'react';
import {
  Download,
  ExternalLink,
  Eye,
  FileText,
  Loader2,
  RefreshCw,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface PaymentProofItem {
  id: string;
  originalName: string;
  mimeType: string;
  submittedAt?: string;
}

export function buildPaymentProofUrl(
  paymentId: string,
  proofId?: string,
  options?: { download?: boolean; cacheBust?: number },
): string {
  const params = new URLSearchParams();
  if (proofId) params.set('proofId', proofId);
  if (options?.download) params.set('download', '1');
  if (options?.cacheBust !== undefined && options.cacheBust > 0) {
    params.set('v', String(options.cacheBust));
  }
  const qs = params.toString();
  return `/api/admin/ops/payments/${paymentId}/proof${qs ? `?${qs}` : ''}`;
}

function isPdfMime(mimeType?: string, originalName?: string): boolean {
  const normalized = (mimeType || '').toLowerCase();
  if (normalized === 'application/pdf') return true;
  return (originalName || '').toLowerCase().endsWith('.pdf');
}

interface PaymentProofPreviewProps {
  paymentId: string;
  proof: PaymentProofItem | null | undefined;
  onOpenModal: (proof: PaymentProofItem) => void;
  compact?: boolean;
}

export function PaymentProofPreview({
  paymentId,
  proof,
  onOpenModal,
  compact = false,
}: PaymentProofPreviewProps) {
  const [retryCount, setRetryCount] = useState(0);
  const [imageLoading, setImageLoading] = useState(true);
  const [imageError, setImageError] = useState(false);

  const proofId = proof?.id;
  useEffect(() => {
    setImageLoading(true);
    setImageError(false);
    setRetryCount(0);
  }, [paymentId, proofId]);

  if (!proof) {
    return (
      <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-6 text-center text-xs font-medium text-[#64748B]">
        No payment proof uploaded
      </div>
    );
  }

  const isPdf = isPdfMime(proof.mimeType, proof.originalName);
  const viewUrl = buildPaymentProofUrl(paymentId, proof.id, {
    cacheBust: retryCount,
  });
  const downloadUrl = buildPaymentProofUrl(paymentId, proof.id, {
    download: true,
  });

  if (isPdf) {
    return (
      <div className="space-y-3 rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] p-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF4FF] text-[#477BC4]">
            <FileText className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-[#29384C]">
              {proof.originalName || 'Payment Receipt (PDF)'}
            </p>
            <p className="text-[11px] text-[#64748B]">PDF Document</p>
          </div>
        </div>
        {!compact ? (
          <iframe
            title="Payment Proof PDF"
            src={viewUrl}
            className="hidden h-80 w-full rounded-xl border border-[#E3EAF2] bg-white sm:block"
          />
        ) : null}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onOpenModal(proof)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-white px-3 py-1.5 text-xs font-semibold text-[#477BC4] hover:bg-[#F4F8FF]"
          >
            <Eye className="h-3.5 w-3.5" />
            View Payment Proof
          </button>
          <a
            href={viewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-white px-3 py-1.5 text-xs font-semibold text-[#29384C] hover:bg-[#F8FAFC]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open PDF
          </a>
          <a
            href={downloadUrl}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-white px-3 py-1.5 text-xs font-semibold text-[#29384C] hover:bg-[#F8FAFC]"
          >
            <Download className="h-3.5 w-3.5" />
            Download Payment Proof
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="relative w-full overflow-hidden rounded-xl border border-[#E3EAF2] bg-[#F8FAFC]">
        {imageLoading && !imageError ? (
          <div className="flex min-h-[160px] items-center justify-center gap-2 px-4 py-8 text-xs font-medium text-[#64748B]">
            <Loader2 className="h-4 w-4 animate-spin text-[#477BC4]" />
            Loading payment proof...
          </div>
        ) : null}

        {imageError ? (
          <div className="flex min-h-[160px] flex-col items-center justify-center gap-3 px-4 py-6 text-center">
            <p className="text-xs font-medium text-[#B91C1C]">
              Unable to load payment proof preview.
            </p>
            <button
              type="button"
              onClick={() => {
                setImageError(false);
                setImageLoading(true);
                setRetryCount((c) => c + 1);
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#29384C] hover:bg-[#F4F8FF]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onOpenModal(proof)}
            className={`block w-full cursor-zoom-in text-left ${
              imageLoading ? 'h-0 overflow-hidden opacity-0' : 'opacity-100'
            }`}
            aria-label="Open full-screen payment proof preview"
          >
            <img
              key={`${proof.id}-${retryCount}`}
              src={viewUrl}
              alt={proof.originalName || 'Uploaded payment proof'}
              onLoad={() => {
                setImageLoading(false);
                setImageError(false);
              }}
              onError={() => {
                setImageLoading(false);
                setImageError(true);
              }}
              className={`mx-auto w-full max-w-full object-contain ${
                compact ? 'max-h-56' : 'max-h-72 sm:max-h-96'
              }`}
            />
          </button>
        )}
      </div>

      {!imageError && !imageLoading ? (
        <p className="text-center text-[11px] text-[#64748B]">
          Tap image to zoom full screen
        </p>
      ) : null}
    </div>
  );
}

interface PaymentProofModalProps {
  open: boolean;
  paymentId: string;
  proof: PaymentProofItem | null;
  onClose: () => void;
}

export function PaymentProofModal({
  open,
  paymentId,
  proof,
  onClose,
}: PaymentProofModalProps) {
  const [zoom, setZoom] = useState(1);
  const [retryCount, setRetryCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!open) return;
    setZoom(1);
    setRetryCount(0);
    setLoading(true);
    setError(false);
  }, [open, paymentId, proof?.id]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open || !proof) return null;

  const isPdf = isPdfMime(proof.mimeType, proof.originalName);
  const viewUrl = buildPaymentProofUrl(paymentId, proof.id, {
    cacheBust: retryCount,
  });
  const downloadUrl = buildPaymentProofUrl(paymentId, proof.id, {
    download: true,
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/80 p-2 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Payment Proof Preview"
      onClick={onClose}
    >
      <div
        className="flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3EAF2] px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sm font-bold text-[#29384C]">
              Payment Proof Preview
            </h3>
            {proof.originalName ? (
              <p className="truncate text-[11px] text-[#64748B]">
                {proof.originalName}
              </p>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5">
            {!isPdf ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))
                  }
                  className="cursor-pointer rounded-lg border border-[#E3EAF2] p-1.5 text-[#29384C] hover:bg-[#F8FAFC]"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="min-w-[44px] text-center text-xs font-semibold text-[#29384C]">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))
                  }
                  className="cursor-pointer rounded-lg border border-[#E3EAF2] p-1.5 text-[#29384C] hover:bg-[#F8FAFC]"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="cursor-pointer rounded-lg border border-[#E3EAF2] p-1.5 text-[#29384C] hover:bg-[#F8FAFC]"
                  aria-label="Reset zoom"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </>
            ) : null}
            <a
              href={downloadUrl}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E3EAF2] bg-[#F4F8FF] px-2.5 py-1.5 text-xs font-semibold text-[#477BC4] hover:bg-[#E7F0FF]"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Download</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-lg p-1.5 text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#29384C]"
              aria-label="Close preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-[#F8FAFC] p-2 sm:p-4">
          {isPdf ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E3EAF2] bg-white p-3">
                <p className="text-xs text-[#64748B]">
                  If the PDF does not render inline on your mobile browser, open
                  or download it directly.
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={viewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#477BC4] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open PDF in New Tab
                  </a>
                  <a
                    href={downloadUrl}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-white px-3 py-1.5 text-xs font-semibold text-[#29384C]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Payment Proof
                  </a>
                </div>
              </div>
              <iframe
                title="Payment Proof PDF Fullscreen"
                src={viewUrl}
                className="h-[68dvh] w-full rounded-xl border border-[#E3EAF2] bg-white"
              />
            </div>
          ) : (
            <div className="flex min-h-[240px] items-center justify-center">
              {loading && !error ? (
                <div className="flex items-center gap-2 py-12 text-xs font-medium text-[#64748B]">
                  <Loader2 className="h-5 w-5 animate-spin text-[#477BC4]" />
                  Loading payment proof...
                </div>
              ) : null}

              {error ? (
                <div className="flex flex-col items-center gap-3 py-12 text-center">
                  <p className="text-xs font-medium text-[#B91C1C]">
                    Failed to load payment proof.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setError(false);
                      setLoading(true);
                      setRetryCount((c) => c + 1);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-white px-4 py-2 text-xs font-semibold text-[#29384C]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry
                  </button>
                </div>
              ) : (
                <div className="w-full overflow-auto text-center">
                  <img
                    key={`modal-${proof.id}-${retryCount}`}
                    src={viewUrl}
                    alt={proof.originalName || 'Payment proof'}
                    onLoad={() => {
                      setLoading(false);
                      setError(false);
                    }}
                    onError={() => {
                      setLoading(false);
                      setError(true);
                    }}
                    style={{
                      width: `${Math.round(zoom * 100)}%`,
                      maxWidth: zoom <= 1 ? '100%' : 'none',
                    }}
                    className={`mx-auto rounded-xl object-contain ${
                      loading
                        ? 'h-0 overflow-hidden opacity-0'
                        : 'max-h-[75dvh] opacity-100'
                    }`}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
