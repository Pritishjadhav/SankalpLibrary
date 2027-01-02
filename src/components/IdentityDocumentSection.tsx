import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ExternalLink,
  FileText,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CustomSelect } from './CustomSelect';
import {
  ID_PROOF_OPTIONS,
  ID_PROOF_REQUIRES_BACK,
} from '../schemas/studentProfileSchema';
import { cn } from '../utils/cn';
import {
  compressImageFileIfNeeded,
  scanIdentityDocumentInBrowser,
  type OcrProgressUpdate,
} from '../utils/documentOcr';

export interface IdentityDocInfo {
  id: string;
  kind: 'ID_FRONT' | 'ID_BACK';
  idProofType: string | null;
  idProofName?: string | null;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  downloadUrl?: string;
  updatedAt?: string;
}

interface IdentityDocumentSectionProps {
  idFront: IdentityDocInfo | null;
  idBack: IdentityDocInfo | null;
  idProofType: string;
  idProofName: string;
  idDetectionStatus: string;
  uploadProgress: { ID_FRONT: number | null; ID_BACK: number | null };
  onUploadFile: (
    kind: 'ID_FRONT' | 'ID_BACK',
    file: File,
    meta?: {
      idProofType?: string;
      idProofName?: string;
      idDetectionStatus?: string;
    },
  ) => Promise<void>;
  onRemoveFile: (kind: 'ID_FRONT' | 'ID_BACK') => Promise<void>;
  onOpenCamera: (kind: 'ID_FRONT' | 'ID_BACK') => void;
  onUpdateIdMeta: (meta: {
    idProofType?: string;
    idProofName?: string;
    detectedIdProofType?: string;
    idDetectionStatus?: string;
    idConfirmedByStudent?: boolean;
  }) => void;
  idProofTypeError?: string;
  idProofNameError?: string;
  pendingCameraFile?: { kind: 'ID_FRONT' | 'ID_BACK'; file: File } | null;
  onClearPendingCameraFile?: () => void;
}

export function IdentityDocumentSection({
  idFront,
  idBack,
  idProofType,
  idProofName,
  idDetectionStatus,
  uploadProgress,
  onUploadFile,
  onRemoveFile,
  onOpenCamera,
  onUpdateIdMeta,
  idProofTypeError,
  idProofNameError,
  pendingCameraFile,
  onClearPendingCameraFile,
}: IdentityDocumentSectionProps) {
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState<OcrProgressUpdate | null>(
    null,
  );
  const [scanError, setScanError] = useState<string | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [localPreviewName, setLocalPreviewName] = useState<string>('');
  const [localPreviewIsPdf, setLocalPreviewIsPdf] = useState(false);
  const [pendingUploadFile, setPendingUploadFile] = useState<{
    kind: 'ID_FRONT' | 'ID_BACK';
    file: File;
  } | null>(null);
  const [rejectionState, setRejectionState] = useState<{
    status: 'INVALID' | 'UNREADABLE' | 'UNCERTAIN' | 'FAILED';
    title: string;
    message: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastScannedFilesRef = useRef<File[]>([]);
  const abortControllerRef = useRef<AbortController | null>(null);
  const scanSeqRef = useRef(0);
  const userCancelledRef = useRef(false);

  // Revoke previous object URL without aborting active OCR scans
  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    };
  }, [localPreviewUrl]);

  // Abort active OCR scan ONLY when the component unmounts
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const runScanAndUpload = async (
    files: File[],
    uploadTarget?: { kind: 'ID_FRONT' | 'ID_BACK'; file: File },
  ) => {
    if (files.length === 0) return;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    userCancelledRef.current = false;
    const seq = ++scanSeqRef.current;

    lastScannedFilesRef.current = files;
    setScanning(true);
    setScanError(null);
    setRejectionState(null);
    setScanProgress({
      stage: 'PREPARING',
      progress: 8,
      message: 'Checking your identity document...',
    });

    try {
      const result = await scanIdentityDocumentInBrowser(
        files,
        (update) => {
          if (scanSeqRef.current === seq) {
            setScanProgress(update);
          }
        },
        controller.signal,
      );
      if (controller.signal.aborted || scanSeqRef.current !== seq) return;

      if (result.detectionStatus === 'INVALID') {
        setPendingUploadFile(null);
        setRejectionState({
          status: 'INVALID',
          title: 'Invalid Identity Document',
          message:
            'Invalid identity document. Please upload or scan a clear and valid identity proof.',
        });
        return;
      }

      if (result.detectionStatus === 'UNREADABLE') {
        if (uploadTarget) setPendingUploadFile(uploadTarget);
        setRejectionState({
          status: 'UNREADABLE',
          title: 'Unable to Identify Document',
          message:
            'Unable to read your identity document. Please capture a clearer photograph and try again.',
        });
        return;
      }

      if (result.detectionStatus === 'UNCERTAIN' || !result.detectedType) {
        if (uploadTarget) setPendingUploadFile(uploadTarget);
        setRejectionState({
          status: 'UNCERTAIN',
          title: 'Unable to Identify Document',
          message:
            'Unable to read your identity document. Please capture a clearer photograph and try again.',
        });
        return;
      }

      const detectedType = result.detectedType;
      const detectedName =
        detectedType === 'Other' ? result.suggestedOtherName || '' : '';

      onUpdateIdMeta({
        detectedIdProofType: detectedType,
        idProofType: detectedType,
        idProofName: detectedName,
        idDetectionStatus: result.detectionStatus,
        idConfirmedByStudent: true,
      });

      if (uploadTarget) {
        setPendingUploadFile(null);
        await onUploadFile(uploadTarget.kind, uploadTarget.file, {
          idProofType: detectedType,
          idProofName: detectedName || undefined,
          idDetectionStatus: result.detectionStatus,
        });
      }
    } catch (err) {
      if (scanSeqRef.current !== seq) return;
      if (
        err instanceof DOMException &&
        err.name === 'AbortError' &&
        userCancelledRef.current
      ) {
        setScanError(
          'Document check cancelled. Please upload or scan your identity document again.',
        );
      } else {
        if (uploadTarget) setPendingUploadFile(uploadTarget);
        const errMsg =
          err instanceof Error && err.message
            ? err.message
            : 'Unable to process your identity document.';
        const isDecodeErr = /decode|image|canvas|format/i.test(errMsg);
        const isNetworkErr = /network|fetch|timeout/i.test(errMsg);
        setRejectionState({
          status: 'FAILED',
          title: isNetworkErr
            ? 'Network or Upload Error'
            : isDecodeErr
              ? 'Image Processing Failed'
              : 'Unable to Identify Document',
          message: isNetworkErr
            ? 'Network error while uploading your document. Please check your connection and try again.'
            : isDecodeErr
              ? 'Could not process the captured image. Please retake or upload a JPG, PNG, WebP, or PDF file.'
              : 'OCR initialization or scanning failed. Please retry or upload a clearer photograph.',
        });
      }
    } finally {
      if (scanSeqRef.current === seq) {
        abortControllerRef.current = null;
        setScanning(false);
        setScanProgress(null);
      }
    }
  };

  const handleDocumentSelected = async (
    kind: 'ID_FRONT' | 'ID_BACK',
    rawFile: File | undefined,
  ) => {
    if (!rawFile) return;
    setScanError(null);
    setRejectionState(null);

    let file = rawFile;
    try {
      file = await compressImageFileIfNeeded(rawFile, {
        maxDimension: 1800,
        targetMaxBytes: 4.5 * 1024 * 1024,
        quality: 0.86,
      });
    } catch {
      file = rawFile;
    }

    if (kind === 'ID_FRONT') {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
      const isPdf =
        file.type === 'application/pdf' ||
        file.name.toLowerCase().endsWith('.pdf');
      setLocalPreviewIsPdf(isPdf);
      setLocalPreviewName(file.name);
      setLocalPreviewUrl(isPdf ? null : URL.createObjectURL(file));
    }

    const filesToScan =
      kind === 'ID_FRONT'
        ? [file]
        : lastScannedFilesRef.current.length > 0
          ? [lastScannedFilesRef.current[0], file]
          : [file];

    await runScanAndUpload(filesToScan, { kind, file });
  };

  useEffect(() => {
    if (pendingCameraFile) {
      const { kind, file } = pendingCameraFile;
      onClearPendingCameraFile?.();
      void handleDocumentSelected(kind, file);
    }
  }, [pendingCameraFile]); // eslint-disable-line react-hooks/exhaustive-deps

  const hasFront = Boolean(idFront);
  const showBackOption =
    hasFront && (ID_PROOF_REQUIRES_BACK[idProofType] || Boolean(idBack));

  return (
    <section className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
      <div>
        <h2 className="text-base font-semibold text-[#29384C]">
          Identity Verification Document{' '}
          <span className="text-[#477BC4]">*</span>
        </h2>
        <p className="mt-1 text-xs text-[#64748B]">
          Upload or capture a clear photograph or PDF of your valid identity
          document. We will automatically identify the document type.
        </p>
      </div>

      {/* Hidden file input for Upload Again */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/webp,application/pdf"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          void handleDocumentSelected('ID_FRONT', f);
        }}
      />

      {/* Before Upload */}
      {!hasFront && !scanning ? (
        <div className="mt-4 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#477BC4] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#3666AB]">
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Upload Document</span>
              <input
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/webp,application/pdf"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  void handleDocumentSelected('ID_FRONT', f);
                }}
              />
            </label>

            <button
              type="button"
              onClick={() => onOpenCamera('ID_FRONT')}
              className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#477BC4]/35 bg-[#F4F8FF] px-5 py-2.5 text-xs font-semibold text-[#477BC4] transition-colors hover:bg-[#E4EDFA]"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              <span>Take Photo</span>
            </button>
          </div>

          <div className="grid gap-3 text-xs text-[#64748B] sm:grid-cols-2">
            <div className="rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] p-3.5">
              <p className="font-semibold text-[#29384C]">
                Supported Formats &amp; Instructions
              </p>
              <p className="mt-1">
                Accepted formats: <strong>JPG, JPEG, PNG, WebP, PDF</strong>{' '}
                (Max 5 MB per file). Supported documents: Aadhaar Card (masked
                recommended), PAN Card, Driving Licence, Passport, College ID
                Card, or other valid identity cards.
              </p>
            </div>
            <div className="rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] p-3.5">
              <p className="flex items-center gap-1.5 font-semibold text-[#29384C]">
                <ShieldCheck className="h-4 w-4 text-[#477BC4]" />
                Privacy Notice
              </p>
              <p className="mt-1">
                Document classification runs locally in your browser. Accepted
                documents are stored privately and accessible only to you and
                authorized administrators.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* During Scanning */}
      {scanning ? (
        <div className="mt-4 space-y-3 rounded-2xl border border-[#477BC4]/30 bg-[#F4F8FF] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#477BC4] text-white">
                <ScanLine className="h-5 w-5 animate-pulse" />
              </span>
              <div>
                <p className="text-xs font-bold text-[#29384C]">
                  {scanProgress?.message || 'Checking your identity document...'}
                </p>
                <p className="text-[11px] text-[#64748B]">
                  {scanProgress?.progress ?? 10}%
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                userCancelledRef.current = true;
                abortControllerRef.current?.abort();
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-white px-3 py-1.5 text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2]"
            >
              <X className="h-3.5 w-3.5" />
              Cancel Scan
            </button>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-white">
            <div
              className="h-full bg-[#477BC4] transition-all duration-300"
              style={{ width: `${scanProgress?.progress ?? 15}%` }}
            />
          </div>
        </div>
      ) : null}

      {/* Invalid / Unreadable / Uncertain Document Banner */}
      {!scanning && rejectionState ? (
        <div
          role="alert"
          className={cn(
            'mt-4 space-y-3 rounded-2xl border p-4 text-xs',
            rejectionState.status === 'INVALID'
              ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
              : 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]',
          )}
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-bold">{rejectionState.title}</p>
              <p className="mt-1">{rejectionState.message}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#29384C] hover:bg-[#F8FAFC]"
            >
              <Upload className="h-3.5 w-3.5 text-[#477BC4]" />
              Upload Again
            </button>
            {rejectionState.status !== 'INVALID' ? (
              <button
                type="button"
                onClick={() => onOpenCamera('ID_FRONT')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#477BC4] hover:bg-[#F4F8FF]"
              >
                <Camera className="h-3.5 w-3.5" />
                Retake Photo
              </button>
            ) : null}
            {lastScannedFilesRef.current.length > 0 ? (
              <button
                type="button"
                onClick={() =>
                  void runScanAndUpload(
                    lastScannedFilesRef.current,
                    pendingUploadFile ?? undefined,
                  )
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#29384C] hover:bg-[#F8FAFC]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Scan Again
              </button>
            ) : null}
          </div>

          {/* Manual fallback ONLY for uncertain plausible documents, NEVER for INVALID receipts */}
          {rejectionState.status === 'UNCERTAIN' && pendingUploadFile ? (
            <div className="mt-2 space-y-2 border-t border-[#FDE68A] pt-3">
              <p className="font-semibold">
                Or select the document type manually to save this document:
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-[220px] flex-1">
                  <CustomSelect
                    id="uncertain-id-proof-select"
                    value={idProofType}
                    onChange={(val) => {
                      onUpdateIdMeta({
                        idProofType: val,
                        idDetectionStatus: 'MANUAL',
                        idConfirmedByStudent: true,
                      });
                    }}
                    options={ID_PROOF_OPTIONS}
                    placeholder="Select document type"
                  />
                </div>
                <button
                  type="button"
                  disabled={!idProofType}
                  onClick={() => {
                    const target = pendingUploadFile;
                    if (!target || !idProofType) return;
                    setPendingUploadFile(null);
                    setRejectionState(null);
                    void onUploadFile(target.kind, target.file, {
                      idProofType,
                      idProofName: idProofName || undefined,
                      idDetectionStatus: 'MANUAL',
                    });
                  }}
                  className="cursor-pointer rounded-xl bg-[#477BC4] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
                >
                  Confirm &amp; Upload
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {scanError ? (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{scanError}</span>
        </div>
      ) : null}

      {/* Accepted Document State */}
      {hasFront && !scanning ? (
        <div className="mt-4 space-y-4">
          {uploadProgress.ID_FRONT !== null ? (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E4EDFA]">
              <div
                className="h-full bg-[#477BC4]"
                style={{ width: `${uploadProgress.ID_FRONT}%` }}
              />
            </div>
          ) : null}

          {idProofType ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#BBF7D0] bg-[#F2FBF6] px-4 py-3 text-xs text-[#1B5E3A]">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803D]" />
                <span>
                  <strong>
                    Detected Document: {idProofType}
                    {idProofType === 'Other' && idProofName
                      ? ` (${idProofName})`
                      : ''}
                  </strong>{' '}
                  — Identity document accepted successfully.
                </span>
              </div>
              {idDetectionStatus === 'MANUAL' ? (
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#477BC4]">
                  Manually Selected
                </span>
              ) : null}
            </div>
          ) : null}

          {idProofTypeError ? (
            <p role="alert" className="text-xs text-[#DC2626]">
              {idProofTypeError}
            </p>
          ) : null}

          {/* Identity Proof Name (Only when Other is selected/classified) */}
          {idProofType === 'Other' ? (
            <div className="rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] p-4">
              <label
                htmlFor="profile-idProofName"
                className="block text-xs font-semibold text-[#29384C]"
              >
                Identity Proof Name <span className="text-[#477BC4]">*</span>
              </label>
              <input
                id="profile-idProofName"
                type="text"
                value={idProofName}
                onChange={(e) =>
                  onUpdateIdMeta({ idProofName: e.target.value })
                }
                placeholder="e.g., Voter ID Card, Employee ID Card"
                className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-[#E3EAF2] bg-white px-3.5 py-2 text-sm text-[#29384C] focus:border-[#477BC4] focus:outline-none focus:ring-3 focus:ring-[#E4EDFA]"
              />
              {idProofNameError ? (
                <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                  {idProofNameError}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Front / Main Document */}
            <div className="space-y-3 rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#29384C]">
                  Uploaded Identity Document
                </span>
                <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#059669]">
                  Accepted
                </span>
              </div>
              {idFront ? (
                <div className="flex items-center gap-3">
                  {idFront.mimeType === 'application/pdf' ||
                  localPreviewIsPdf ? (
                    <FileText className="h-9 w-9 shrink-0 text-[#477BC4]" />
                  ) : (
                    <img
                      src={localPreviewUrl || idFront.url}
                      alt={idFront.originalName}
                      className="h-16 w-24 shrink-0 rounded-lg border border-[#E3EAF2] bg-white object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-[#29384C]">
                      {localPreviewName || idFront.originalName}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      {(idFront.sizeBytes / 1024).toFixed(0)} KB
                    </p>
                  </div>
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2">
                {idFront ? (
                  <a
                    href={idFront.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-white px-3 py-1.5 text-xs font-semibold text-[#477BC4] hover:bg-[#F4F8FF]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>View Document</span>
                  </a>
                ) : null}
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-white px-3 py-1.5 text-xs font-semibold text-[#29384C] hover:bg-[#F4F8FF]">
                  <Upload className="h-3.5 w-3.5 text-[#477BC4]" />
                  <span>Replace</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp,application/pdf"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      void handleDocumentSelected('ID_FRONT', f);
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => onOpenCamera('ID_FRONT')}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-white px-3 py-1.5 text-xs font-semibold text-[#477BC4] hover:bg-[#F4F8FF]"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>Retake</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRejectionState(null);
                    void onRemoveFile('ID_FRONT');
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#FECACA] bg-white px-3 py-1.5 text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove</span>
                </button>
              </div>
            </div>

            {/* Optional Back Side */}
            {showBackOption ? (
              <div className="space-y-3 rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#29384C]">
                    Document Back Side (Optional)
                  </span>
                  {idBack ? (
                    <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#059669]">
                      Uploaded
                    </span>
                  ) : null}
                </div>
                {idBack ? (
                  <div className="flex items-center gap-3">
                    {idBack.mimeType === 'application/pdf' ? (
                      <FileText className="h-9 w-9 shrink-0 text-[#477BC4]" />
                    ) : (
                      <img
                        src={idBack.url}
                        alt={idBack.originalName}
                        className="h-16 w-24 shrink-0 rounded-lg border border-[#E3EAF2] bg-white object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-[#29384C]">
                        {idBack.originalName}
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        {(idBack.sizeBytes / 1024).toFixed(0)} KB
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-[#64748B]">
                    Optionally upload or capture the back side of your document.
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  {idBack ? (
                    <a
                      href={idBack.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-white px-3 py-1.5 text-xs font-semibold text-[#477BC4] hover:bg-[#F4F8FF]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>View</span>
                    </a>
                  ) : null}
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-white px-3 py-1.5 text-xs font-semibold text-[#29384C] hover:bg-[#F4F8FF]">
                    <Upload className="h-3.5 w-3.5 text-[#477BC4]" />
                    <span>{idBack ? 'Replace' : 'Upload Back'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/jpg,image/png,image/webp,application/pdf"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        void handleDocumentSelected('ID_BACK', f);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => onOpenCamera('ID_BACK')}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-white px-3 py-1.5 text-xs font-semibold text-[#477BC4] hover:bg-[#F4F8FF]"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>Take Photo</span>
                  </button>
                  {idBack ? (
                    <button
                      type="button"
                      onClick={() => void onRemoveFile('ID_BACK')}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#FECACA] bg-white px-3 py-1.5 text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
