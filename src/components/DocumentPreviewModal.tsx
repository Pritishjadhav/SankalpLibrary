import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  Download,
  ExternalLink,
  FileText,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface PreviewDocumentState {
  title: string;
  url: string;
  mimeType: string;
  downloadUrl?: string;
  onDownload?: () => void;
  downloading?: boolean;
}

interface DocumentPreviewModalProps {
  doc: PreviewDocumentState | null;
  onClose: () => void;
}

export function DocumentPreviewModal({
  doc,
  onClose,
}: DocumentPreviewModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const [zoom, setZoom] = useState(1);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!doc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [doc, onClose]);

  const isPdf = doc?.mimeType === 'application/pdf';
  const imgFailed = Boolean(doc && failedUrl === doc.url);

  return (
    <AnimatePresence>
      {doc ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="shared-doc-preview-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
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
            className="relative z-10 flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-[22px] border border-[#E3EAF2] bg-[#FFFFFF] shadow-2xl"
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3EAF2] bg-[#FAFBFD] px-4 py-3.5 sm:px-5">
              <div className="flex min-w-0 items-center gap-2">
                <FileText className="h-4 w-4 shrink-0 text-[#477BC4]" />
                <h2
                  id="shared-doc-preview-title"
                  className="truncate text-sm font-bold text-[#29384C] sm:text-base"
                >
                  {doc.title}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {!isPdf && !imgFailed ? (
                  <div className="mr-1 inline-flex items-center gap-0.5 rounded-xl border border-[#E3EAF2] bg-white p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        setZoom((z) =>
                          Math.max(0.5, Number((z - 0.25).toFixed(2))),
                        )
                      }
                      aria-label="Zoom out document"
                      className="cursor-pointer rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F8FF] hover:text-[#29384C]"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <span className="tabular-nums-jakarta min-w-[38px] text-center text-[11px] font-semibold text-[#29384C]">
                      {Math.round(zoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setZoom((z) =>
                          Math.min(2, Number((z + 0.25).toFixed(2))),
                        )
                      }
                      aria-label="Zoom in document"
                      className="cursor-pointer rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F8FF] hover:text-[#29384C]"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoom(1)}
                      aria-label="Reset document zoom"
                      className="cursor-pointer rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F8FF] hover:text-[#477BC4]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : null}

                {doc.onDownload ? (
                  <button
                    type="button"
                    disabled={doc.downloading}
                    onClick={doc.onDownload}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#477BC4] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#3666AB] disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download</span>
                  </button>
                ) : doc.downloadUrl ? (
                  <a
                    href={doc.downloadUrl}
                    download
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#477BC4] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#3666AB]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download</span>
                  </a>
                ) : null}

                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    onClose();
                  }}
                  aria-label="Close document preview"
                  className="cursor-pointer rounded-xl p-1.5 text-[#64748B] hover:bg-[#F4F8FF] hover:text-[#29384C]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-auto bg-[#F4F8FF]/50 p-4 sm:p-6">
              {isPdf ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D4E2F4] bg-[#FFFFFF] px-3.5 py-2.5 text-xs text-[#64748B]">
                    <span>
                      If PDF preview is not supported on your mobile browser,
                      open or download the file directly.
                    </span>
                    <a
                      href={doc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#477BC4] hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Open PDF</span>
                    </a>
                  </div>
                  <iframe
                    title={doc.title}
                    src={doc.url}
                    className="h-[62dvh] w-full rounded-xl border border-[#E3EAF2] bg-[#FFFFFF]"
                  />
                </div>
              ) : imgFailed ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-8 text-center text-xs text-[#92400E]">
                  <AlertTriangle className="h-8 w-8 text-[#D97706]" />
                  <p className="mt-2 font-bold">
                    Document file could not be loaded from storage.
                  </p>
                  <p className="mt-1 text-[#B45309]">
                    Please re-upload the document or try downloading it.
                  </p>
                </div>
              ) : (
                <div className="flex min-h-[240px] items-center justify-center overflow-auto">
                  <img
                    src={doc.url}
                    alt={doc.title}
                    onError={() => setFailedUrl(doc.url)}
                    style={{
                      transform: `scale(${zoom})`,
                      transformOrigin: 'center center',
                    }}
                    className="max-h-[66dvh] w-auto max-w-full rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] object-contain transition-transform duration-150"
                  />
                </div>
              )}
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
