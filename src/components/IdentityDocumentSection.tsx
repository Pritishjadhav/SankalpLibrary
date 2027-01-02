import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  FileText,
  Info,
  Loader2,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CustomSelect } from './CustomSelect';
import { cn } from '../utils/cn';
import {
  ID_PROOF_OPTIONS,
  ID_PROOF_REQUIRES_BACK,
} from '../schemas/studentProfileSchema';
import type {
  DocumentAnalysisResult,
  ExtractedProfileFields,
} from '../utils/documentClassifier';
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

interface ExistingProfileValues {
  fullName?: string;
  gender?: string;
  dateOfBirth?: string;
  residentialAddress?: string;
  villageCity?: string;
  taluka?: string;
  district?: string;
  state?: string;
  pinCode?: string;
  institutionName?: string;
  courseName?: string;
}

interface IdentityDocumentSectionProps {
  idFront: IdentityDocInfo | null;
  idBack: IdentityDocInfo | null;
  idProofType: string;
  idProofName: string;
  detectedIdProofType: string;
  idDetectionStatus: string;
  idOcrStatus: string;
  idConfirmedByStudent: boolean;
  existingValues: ExistingProfileValues;
  uploadProgress: { ID_FRONT: number | null; ID_BACK: number | null };
  onUploadFile: (
    kind: 'ID_FRONT' | 'ID_BACK',
    file: File,
    meta?: { idProofType?: string; idProofName?: string },
  ) => Promise<void>;
  onRemoveFile: (kind: 'ID_FRONT' | 'ID_BACK') => Promise<void>;
  onOpenCamera: (kind: 'ID_FRONT' | 'ID_BACK') => void;
  onUpdateIdMeta: (meta: {
    idProofType?: string;
    idProofName?: string;
    detectedIdProofType?: string;
    idDetectionStatus?: string;
    idOcrStatus?: string;
    idConfirmedByStudent?: boolean;
  }) => void;
  onApplyExtractedFields: (fields: ExtractedProfileFields) => void;
  idProofTypeError?: string;
  idProofNameError?: string;
  pendingCameraFile?: { kind: 'ID_FRONT' | 'ID_BACK'; file: File } | null;
  onClearPendingCameraFile?: () => void;
}

const FIELD_LABELS: Array<{ key: keyof ExtractedProfileFields; label: string }> = [
  { key: 'fullName', label: 'Full Name' },
  { key: 'dateOfBirthDisplay', label: 'Date of Birth' },
  { key: 'yearOfBirth', label: 'Year of Birth (Full DOB required manually)' },
  { key: 'gender', label: 'Gender' },
  { key: 'residentialAddress', label: 'Residential Address' },
  { key: 'villageCity', label: 'Village / City' },
  { key: 'taluka', label: 'Taluka' },
  { key: 'district', label: 'District' },
  { key: 'state', label: 'State' },
  { key: 'pinCode', label: 'PIN Code' },
  { key: 'institutionName', label: 'School / College / University Name' },
  { key: 'courseName', label: 'Course / Degree Name' },
  { key: 'idProofName', label: 'Identity Proof Name' },
];

export function IdentityDocumentSection({
  idFront,
  idBack,
  idProofType,
  idProofName,
  detectedIdProofType,
  idDetectionStatus,
  idConfirmedByStudent,
  existingValues,
  uploadProgress,
  onUploadFile,
  onRemoveFile,
  onOpenCamera,
  onUpdateIdMeta,
  onApplyExtractedFields,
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
  const [analysis, setAnalysis] = useState<DocumentAnalysisResult | null>(null);
  const [reviewAppliedMsg, setReviewAppliedMsg] = useState<string | null>(null);
  const [manualCorrectionOpen, setManualCorrectionOpen] = useState(false);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [localPreviewName, setLocalPreviewName] = useState<string>('');
  const [localPreviewIsPdf, setLocalPreviewIsPdf] = useState(false);
  const [selectedExtractedChoices, setSelectedExtractedChoices] = useState<
    Record<string, 'extracted' | 'existing'>
  >({});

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

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    };
  }, [localPreviewUrl]);

  const runScanAndUpload = async (
    files: File[],
    uploadTarget?: { kind: 'ID_FRONT' | 'ID_BACK'; file: File },
  ) => {
    if (files.length === 0) return;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    lastScannedFilesRef.current = files;
    setScanning(true);
    setScanError(null);
    setRejectionState(null);
    setReviewAppliedMsg(null);
    setScanProgress({
      stage: 'PREPARING',
      progress: 8,
      message: 'Detecting your identity document...',
    });

    try {
      const result = await scanIdentityDocumentInBrowser(
        files,
        (update) => setScanProgress(update),
        controller.signal,
      );
      if (controller.signal.aborted) return;

      setAnalysis(result);

      if (result.detectionStatus === 'INVALID') {
        setPendingUploadFile(null);
        setRejectionState({
          status: 'INVALID',
          title: 'Invalid Identity Document',
          message:
            'The uploaded document is not a valid identity proof. Please upload or scan a clear and correct identity document.',
        });
        setManualCorrectionOpen(false);
        return;
      }

      if (result.detectionStatus === 'UNREADABLE') {
        if (uploadTarget) setPendingUploadFile(uploadTarget);
        setRejectionState({
          status: 'UNREADABLE',
          title: 'Unable to Identify Document',
          message:
            'Please scan your identity document carefully. Ensure all text is clearly visible and upload the correct document.',
        });
        setManualCorrectionOpen(false);
        return;
      }

      if (result.detectionStatus === 'UNCERTAIN' || !result.detectedType) {
        if (uploadTarget) setPendingUploadFile(uploadTarget);
        setRejectionState({
          status: 'UNCERTAIN',
          title: 'Unable to Identify Document',
          message:
            'Please scan your identity document carefully. Ensure all text is clearly visible and upload the correct document.',
        });
        setManualCorrectionOpen(true);
        return;
      }

      // Valid identity document detected!
      const detectedType = result.detectedType;
      const detectedName =
        detectedType === 'Other' ? result.fields.idProofName || '' : '';

      const choices: Record<string, 'extracted' | 'existing'> = {};
      for (const { key } of FIELD_LABELS) {
        if (result.fields[key]) {
          choices[key] = 'extracted';
        }
      }
      setSelectedExtractedChoices(choices);

      onUpdateIdMeta({
        detectedIdProofType: detectedType,
        idProofType: detectedType,
        idProofName: detectedName,
        idDetectionStatus: result.detectionStatus,
        idOcrStatus: result.ocrStatus,
        idConfirmedByStudent: false,
      });
      setManualCorrectionOpen(false);

      if (uploadTarget) {
        setPendingUploadFile(null);
        await onUploadFile(uploadTarget.kind, uploadTarget.file, {
          idProofType: detectedType,
          idProofName: detectedName || undefined,
        });
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setScanError(
          'Document scan cancelled. Please upload or scan your identity document again.',
        );
      } else {
        if (uploadTarget) setPendingUploadFile(uploadTarget);
        setRejectionState({
          status: 'FAILED',
          title: 'Unable to Identify Document',
          message:
            'Please scan your identity document carefully. Ensure all text is clearly visible and upload the correct document.',
        });
        setManualCorrectionOpen(true);
      }
    } finally {
      setScanning(false);
      setScanProgress(null);
    }
  };

  const handleDocumentSelected = async (
    kind: 'ID_FRONT' | 'ID_BACK',
    rawFile: File | undefined,
  ) => {
    if (!rawFile) return;
    setScanError(null);
    setRejectionState(null);
    setReviewAppliedMsg(null);

    const file = await compressImageFileIfNeeded(rawFile, {
      maxDimension: 1800,
      targetMaxBytes: 4.5 * 1024 * 1024,
      quality: 0.86,
    });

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

    // Validate & classify BEFORE uploading to private R2 storage
    await runScanAndUpload(filesToScan, { kind, file });
  };

  useEffect(() => {
    if (pendingCameraFile) {
      const { kind, file } = pendingCameraFile;
      onClearPendingCameraFile?.();
      void handleDocumentSelected(kind, file);
    }
  }, [pendingCameraFile]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleConfirmAndApply = () => {
    if (!analysis) return;
    const fieldsToApply: ExtractedProfileFields = {};

    const mapField = (
      extractKey: keyof ExtractedProfileFields,
      existingVal?: string,
    ) => {
      const val = analysis.fields[extractKey];
      if (!val) return;
      const choice = selectedExtractedChoices[extractKey] ?? 'extracted';
      if (existingVal && existingVal.trim() && choice === 'existing') {
        return;
      }
      (fieldsToApply as Record<string, string | undefined>)[extractKey] =
        String(val);
    };

    mapField('fullName', existingValues.fullName);
    if (analysis.fields.dateOfBirth) {
      const choice = selectedExtractedChoices['dateOfBirthDisplay'] ?? 'extracted';
      if (!existingValues.dateOfBirth || choice === 'extracted') {
        fieldsToApply.dateOfBirth = analysis.fields.dateOfBirth;
      }
    }
    mapField('gender', existingValues.gender);
    mapField('residentialAddress', existingValues.residentialAddress);
    mapField('villageCity', existingValues.villageCity);
    mapField('taluka', existingValues.taluka);
    mapField('district', existingValues.district);
    mapField('state', existingValues.state);
    mapField('pinCode', existingValues.pinCode);
    mapField('institutionName', existingValues.institutionName);
    mapField('courseName', existingValues.courseName);
    if (analysis.fields.idProofName) {
      fieldsToApply.idProofName = analysis.fields.idProofName;
    }

    onApplyExtractedFields(fieldsToApply);
    onUpdateIdMeta({
      idConfirmedByStudent: true,
    });
    setReviewAppliedMsg(
      'Document scanned successfully. Your profile details have been automatically filled.',
    );
  };

  const hasFront = Boolean(idFront);
  const showBackOption =
    hasFront &&
    (ID_PROOF_REQUIRES_BACK[idProofType] || Boolean(idBack));

  return (
    <section className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#29384C]">
            Identity Verification Document <span className="text-[#477BC4]">*</span>
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Upload or capture your identity document. We will automatically
            identify the document type and fill your profile details.
          </p>
        </div>
        {hasFront && idProofType ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-3 py-1 text-xs font-semibold text-[#059669]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>
              Detected Document: {idProofType}
              {idProofType === 'Other' && idProofName ? ` (${idProofName})` : ''}
            </span>
          </span>
        ) : null}
      </div>

      {/* Upload & Camera Actions (No dropdown before upload!) */}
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
                (Max 5 MB per file). Supported documents include Aadhaar Card
                (masked recommended), PAN Card, Driving Licence, Passport,
                College ID Card, or other valid ID.
              </p>
            </div>
            <div className="rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] p-3.5">
              <p className="flex items-center gap-1.5 font-semibold text-[#29384C]">
                <ShieldCheck className="h-4 w-4 text-[#477BC4]" />
                Privacy Notice
              </p>
              <p className="mt-1">
                Document scanning runs locally in your browser—files are never
                sent to third-party OCR services. Confirmed documents are stored
                privately in encrypted storage and accessible only to you and
                authorized administrators.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* During Scanning State */}
      {scanning ? (
        <div className="mt-4 space-y-3 rounded-2xl border border-[#477BC4]/30 bg-[#F4F8FF] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#477BC4] text-white">
                <ScanLine className="h-5 w-5 animate-pulse" />
              </span>
              <div>
                <p className="text-xs font-bold text-[#29384C]">
                  {scanProgress?.message || 'Detecting your identity document...'}
                </p>
                <p className="text-[11px] text-[#64748B]">
                  Processing locally in browser ({scanProgress?.progress ?? 10}%)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => abortControllerRef.current?.abort()}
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

          {/* Allow manual confirmation ONLY for uncertain plausible documents, NEVER for INVALID receipts */}
          {rejectionState.status === 'UNCERTAIN' &&
          manualCorrectionOpen &&
          pendingUploadFile ? (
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

      {/* Uploaded Document Controls & Detection Status */}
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

          {idDetectionStatus === 'DETECTED' && idProofType ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#BBF7D0] bg-[#F2FBF6] px-4 py-3 text-xs text-[#1B5E3A]">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803D]" />
                <span>
                  <strong>Identity document detected successfully.</strong>{' '}
                  Detected Document: <strong>{idProofType}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setManualCorrectionOpen((v) => !v)}
                className="cursor-pointer font-semibold text-[#477BC4] underline"
              >
                {manualCorrectionOpen ? 'Hide Type Selector' : 'Change / Correct Type'}
              </button>
            </div>
          ) : null}

          {(idDetectionStatus === 'UNCERTAIN' ||
            idDetectionStatus === 'FAILED' ||
            !idProofType) ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
              <span>
                We couldn&apos;t identify your document automatically. Please
                select the correct document type below.
              </span>
            </div>
          ) : null}

          {scanError ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{scanError}</span>
            </div>
          ) : null}

          {reviewAppliedMsg ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#BBF7D0] bg-[#F2FBF6] px-4 py-3 text-xs font-medium text-[#1B5E3A]">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
              <span>{reviewAppliedMsg}</span>
            </div>
          ) : null}

          {/* Manual Document Type Fallback / Correction */}
          {(manualCorrectionOpen || !idProofType) ? (
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] p-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="id-proof-type-select"
                  className="block text-xs font-semibold text-[#29384C]"
                >
                  Identity Proof Type <span className="text-[#477BC4]">*</span>
                </label>
                <CustomSelect
                  id="id-proof-type-select"
                  value={idProofType}
                  onChange={(val) => {
                    onUpdateIdMeta({
                      idProofType: val,
                      idDetectionStatus:
                        detectedIdProofType && val === detectedIdProofType
                          ? 'DETECTED'
                          : 'MANUAL',
                      idConfirmedByStudent: true,
                      ...(val !== 'Other' ? { idProofName: '' } : {}),
                    });
                  }}
                  options={ID_PROOF_OPTIONS}
                  placeholder="Select document type"
                  hasError={Boolean(idProofTypeError)}
                />
                {idProofTypeError ? (
                  <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                    {idProofTypeError}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Identity Proof Name (Only shown when Other is classified/selected) */}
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
                placeholder="e.g., Voter ID Card, Employee ID Card, University Identity Card"
                className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-[#E3EAF2] bg-white px-3.5 py-2 text-sm text-[#29384C] focus:border-[#477BC4] focus:outline-none focus:ring-3 focus:ring-[#E4EDFA]"
              />
              {idProofNameError ? (
                <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                  {idProofNameError}
                </p>
              ) : null}
            </div>
          ) : null}

          {/* Front & Optional Back Side Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Front Side */}
            <div className="space-y-3 rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#29384C]">
                  Document Front / Main File
                </span>
                <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#059669]">
                  Uploaded
                </span>
              </div>
              {idFront ? (
                <div className="flex items-center gap-2.5">
                  {idFront.mimeType === 'application/pdf' || localPreviewIsPdf ? (
                    <FileText className="h-8 w-8 shrink-0 text-[#477BC4]" />
                  ) : (
                    <img
                      src={localPreviewUrl || idFront.url}
                      alt={idFront.originalName}
                      className="h-14 w-20 shrink-0 rounded-lg border border-[#E3EAF2] bg-white object-cover"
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
                    setAnalysis(null);
                    setReviewAppliedMsg(null);
                    void onRemoveFile('ID_FRONT');
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#FECACA] bg-white px-3 py-1.5 text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove</span>
                </button>
              </div>
            </div>

            {/* Back Side (where applicable) */}
            {showBackOption ? (
              <div className="space-y-3 rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#29384C]">
                    Document Back Side (Optional / Address Side)
                  </span>
                  {idBack ? (
                    <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#059669]">
                      Uploaded
                    </span>
                  ) : null}
                </div>
                {idBack ? (
                  <div className="flex items-center gap-2.5">
                    {idBack.mimeType === 'application/pdf' ? (
                      <FileText className="h-8 w-8 shrink-0 text-[#477BC4]" />
                    ) : (
                      <img
                        src={idBack.url}
                        alt={idBack.originalName}
                        className="h-14 w-20 shrink-0 rounded-lg border border-[#E3EAF2] bg-white object-cover"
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
                    Upload or capture the back side if your address is printed
                    on the back (e.g., Aadhaar or Driving Licence).
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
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

          {/* Extracted Student Information Review Panel */}
          {analysis && !idConfirmedByStudent ? (
            <div className="space-y-4 rounded-2xl border border-[#477BC4]/25 bg-[#F4F8FF]/60 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#29384C]">
                    Extracted Student Information
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Review the extracted details below and click{' '}
                    <strong>Confirm &amp; Apply Details</strong> to fill your
                    profile automatically.
                  </p>
                </div>
                {lastScannedFilesRef.current.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => void runScanAndUpload(lastScannedFilesRef.current)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-white px-3 py-1.5 text-xs font-semibold text-[#29384C] hover:bg-[#F8FAFC]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Scan Again
                  </button>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {FIELD_LABELS.map(({ key, label }) => {
                  const extractedVal = analysis.fields[key];
                  if (!extractedVal) return null;
                  const existingKey =
                    key === 'dateOfBirthDisplay' ? 'dateOfBirth' : key;
                  const existingVal = (
                    existingValues as Record<string, string | undefined>
                  )[existingKey];
                  const hasConflict =
                    Boolean(existingVal?.trim()) &&
                    existingVal?.trim().toLowerCase() !==
                      String(extractedVal).trim().toLowerCase();

                  return (
                    <div
                      key={key}
                      className="rounded-xl border border-[#E3EAF2] bg-white p-3 text-xs"
                    >
                      <p className="font-semibold text-[#64748B]">{label}</p>
                      <p className="mt-1 font-bold text-[#29384C]">
                        {String(extractedVal)}
                      </p>
                      {hasConflict ? (
                        <div className="mt-2 space-y-1 border-t border-[#E3EAF2] pt-2 text-[11px]">
                          <p className="font-semibold text-[#D97706]">
                            Differs from saved value ({existingVal}):
                          </p>
                          <div className="flex flex-wrap gap-3">
                            <label className="flex cursor-pointer items-center gap-1">
                              <input
                                type="radio"
                                name={`choice-${key}`}
                                checked={
                                  (selectedExtractedChoices[key] ?? 'extracted') ===
                                  'extracted'
                                }
                                onChange={() =>
                                  setSelectedExtractedChoices((prev) => ({
                                    ...prev,
                                    [key]: 'extracted',
                                  }))
                                }
                              />
                              <span>Use extracted</span>
                            </label>
                            <label className="flex cursor-pointer items-center gap-1">
                              <input
                                type="radio"
                                name={`choice-${key}`}
                                checked={
                                  selectedExtractedChoices[key] === 'existing'
                                }
                                onChange={() =>
                                  setSelectedExtractedChoices((prev) => ({
                                    ...prev,
                                    [key]: 'existing',
                                  }))
                                }
                              />
                              <span>Keep existing</span>
                            </label>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              {analysis.uncertainFields.length > 0 ? (
                <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E]">
                  <strong>Requires verification:</strong>{' '}
                  {analysis.uncertainFields.join(', ')}
                </div>
              ) : null}

              {analysis.missingFields.length > 0 ? (
                <div className="rounded-xl border border-[#E3EAF2] bg-white px-3.5 py-2.5 text-xs text-[#64748B]">
                  <strong>Could not be extracted (complete manually):</strong>{' '}
                  {analysis.missingFields.join(', ')}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleConfirmAndApply}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Confirm &amp; Apply Details
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleConfirmAndApply();
                    setManualCorrectionOpen(true);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-white px-4 py-2 text-xs font-semibold text-[#29384C] hover:bg-[#F8FAFC]"
                >
                  Edit Details
                </button>
                {lastScannedFilesRef.current.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => void runScanAndUpload(lastScannedFilesRef.current)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-white px-4 py-2 text-xs font-semibold text-[#29384C] hover:bg-[#F8FAFC]"
                  >
                    <Loader2 className="hidden h-3.5 w-3.5" />
                    Scan Again
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
