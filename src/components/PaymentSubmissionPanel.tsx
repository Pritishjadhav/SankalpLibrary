import { useEffect, useRef, useState } from 'react';
import {
  Banknote,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Loader2,
  QrCode,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import QRCode from 'qrcode';
import { CameraCaptureModal } from './CameraCaptureModal';
import { apiFetch } from '../services/apiClient';

export interface PaymentBreakdown {
  baseFeePaise: number;
  extraDays?: number;
  extraDayRatePaise?: number;
  extraChargesPaise?: number;
  depositPaise?: number;
  discountPaise?: number;
  admissionType?: 'OLD_ADMISSION' | 'NEW_ADMISSION';
  depositVerificationStatus?: string;
}

interface PaymentSubmissionPanelProps {
  bookingId: string;
  bookingCode?: string;
  totalPayablePaise: number;
  breakdown?: PaymentBreakdown;
  upiId?: string;
  recipientName?: string;
  qrUrl?: string | null;
  instructions?: string;
  submitLabel?: string;
  onSuccess: (message: string) => void;
}

function fmtInr(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function PaymentSubmissionPanel({
  bookingId,
  bookingCode,
  totalPayablePaise,
  breakdown,
  upiId = '',
  recipientName = 'Sankalp Library',
  qrUrl = null,
  instructions = '',
  submitLabel = 'Submit for Verification',
  onSuccess,
}: PaymentSubmissionPanelProps) {
  const [method, setMethod] = useState<'UPI_QR' | 'CASH'>('UPI_QR');
  const [transactionRef, setTransactionRef] = useState('');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [paymentDate, setPaymentDate] = useState(() =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
      new Date(),
    ),
  );
  const [remarks, setRemarks] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [downloadingQr, setDownloadingQr] = useState(false);
  const [dynamicQrDataUrl, setDynamicQrDataUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const upiSectionRef = useRef<HTMLDivElement | null>(null);
  const prevScrollKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (method !== 'UPI_QR') {
      prevScrollKeyRef.current = `${bookingId}:CASH`;
      return;
    }
    const currentKey = `${bookingId}:UPI_QR`;
    if (prevScrollKeyRef.current === currentKey) return;
    prevScrollKeyRef.current = currentKey;

    const rafId = window.requestAnimationFrame(() => {
      const el = upiSectionRef.current;
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [bookingId, method]);

  useEffect(() => {
    if (qrUrl || !upiId) {
      setDynamicQrDataUrl(null);
      return;
    }
    const amountStr = (totalPayablePaise / 100).toFixed(2);
    const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(recipientName)}&am=${amountStr}&cu=INR`;
    let cancelled = false;
    QRCode.toDataURL(upiUri, {
      width: 512,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((dataUrl) => {
        if (!cancelled) setDynamicQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setDynamicQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [qrUrl, upiId, recipientName, totalPayablePaise]);

  const effectiveQrSrc = qrUrl || dynamicQrDataUrl;

  const handleDownloadQr = async () => {
    if (!effectiveQrSrc || downloadingQr) return;
    setDownloadingQr(true);
    setError(null);
    const filename = bookingCode
      ? `sankalp-upi-qr-${bookingCode}.png`
      : 'sankalp-abhyasika-upi-qr.png';
    try {
      const response = await fetch(effectiveQrSrc);
      if (!response.ok) throw new Error('Unable to fetch QR image.');
      const sourceBlob = await response.blob();

      // Render onto a high-res white-padded PNG canvas so UPI gallery scanners read it cleanly
      const pngBlob = await new Promise<Blob>((resolve) => {
        const objUrl = URL.createObjectURL(sourceBlob);
        const img = new Image();
        img.onload = () => {
          try {
            const size = 640;
            const pad = 48;
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              URL.revokeObjectURL(objUrl);
              resolve(sourceBlob);
              return;
            }
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, size, size);
            ctx.drawImage(img, pad, pad, size - pad * 2, size - pad * 2);
            canvas.toBlob(
              (out) => {
                URL.revokeObjectURL(objUrl);
                resolve(out || sourceBlob);
              },
              'image/png',
              1,
            );
          } catch {
            URL.revokeObjectURL(objUrl);
            resolve(sourceBlob);
          }
        };
        img.onerror = () => {
          URL.revokeObjectURL(objUrl);
          resolve(sourceBlob);
        };
        img.src = objUrl;
      });

      const downloadUrl = URL.createObjectURL(pngBlob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 4000);
    } catch {
      setError('Could not download the QR code. Please take a screenshot or scan directly.');
    } finally {
      setDownloadingQr(false);
    }
  };

  useEffect(() => {
    if (!file || file.type === 'application/pdf') {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const handleFilePick = (picked: File | null) => {
    setError(null);
    if (!picked) {
      setFile(null);
      return;
    }
    const allowed = [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'application/pdf',
    ];
    if (!allowed.includes(picked.type)) {
      setError('Unsupported file type. Please upload JPG, PNG, WebP, or PDF.');
      return;
    }
    if (picked.size > 5 * 1024 * 1024) {
      setError('File size exceeds 5 MB limit.');
      return;
    }
    setFile(picked);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError(
        method === 'CASH'
          ? 'Please upload your official cash payment receipt.'
          : 'Please upload your UPI payment screenshot or PDF proof.',
      );
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('paymentMethod', method);
      fd.append('amountPaid', String(totalPayablePaise / 100));
      fd.append('paymentDate', paymentDate);
      if (method === 'UPI_QR') {
        if (transactionRef.trim()) {
          fd.append('transactionRef', transactionRef.trim());
        }
      } else {
        fd.append('receiptNumber', receiptNumber.trim());
      }
      if (remarks.trim()) {
        fd.append('remarks', remarks.trim());
      }

      const res = await apiFetch<{ success: boolean; message: string }>(
        `/api/booking/${bookingId}/payment-proof`,
        {
          method: 'POST',
          body: fd,
        },
      );
      onSuccess(
        res.message ||
          'Your payment proof has been submitted successfully. Your cabin is temporarily reserved and will be confirmed after Admin verification.',
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to submit payment proof.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Payment Method Selector */}
      <div>
        <p className="mb-2 text-xs font-semibold text-[#29384C]">
          Select Payment Method
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              setMethod('UPI_QR');
              setError(null);
            }}
            className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-4 text-left transition-all ${
              method === 'UPI_QR'
                ? 'border-[#477BC4] bg-[#E8F1FC]/75 ring-2 ring-[#477BC4]/25'
                : 'border-[#E3EAF2] bg-white hover:bg-[#F4F8FF]/60'
            }`}
          >
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                method === 'UPI_QR'
                  ? 'bg-[#477BC4] text-white'
                  : 'bg-[#F4F8FF] text-[#477BC4]'
              }`}
            >
              <QrCode className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-[#29384C]">
                UPI / QR Code Payment
              </p>
              <p className="text-[11px] text-[#64748B]">
                Scan Admin QR &amp; upload screenshot
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setMethod('CASH');
              setError(null);
            }}
            className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-4 text-left transition-all ${
              method === 'CASH'
                ? 'border-[#477BC4] bg-[#E8F1FC]/75 ring-2 ring-[#477BC4]/25'
                : 'border-[#E3EAF2] bg-white hover:bg-[#F4F8FF]/60'
            }`}
          >
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                method === 'CASH'
                  ? 'bg-[#477BC4] text-white'
                  : 'bg-[#F4F8FF] text-[#477BC4]'
              }`}
            >
              <Banknote className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-[#29384C]">
                Cash Payment (Reception)
              </p>
              <p className="text-[11px] text-[#64748B]">
                Pay at library desk &amp; upload receipt
              </p>
            </div>
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]">
          {error}
        </div>
      ) : null}

      {method === 'UPI_QR' ? (
        <div
          ref={upiSectionRef}
          className="scroll-mt-20 space-y-4 rounded-2xl border border-[#E3EAF2] bg-[#F4F8FF]/45 p-4 sm:p-5"
        >
          {/* UPI Payment Checkout Header & Total Payable Above QR Code */}
          <div className="rounded-xl border border-[#D4E2F6] bg-white p-4 text-center shadow-xs">
            <p className="text-xs font-bold tracking-wide text-[#477BC4] uppercase">
              UPI Payment Checkout{bookingCode ? ` • ${bookingCode}` : ''}
            </p>
            <p className="mt-2 text-xs font-semibold text-[#64748B]">
              Total Payable Amount
            </p>
            <p className="mt-1 text-3xl font-extrabold tracking-tight text-[#29384C] sm:text-4xl">
              {fmtInr(totalPayablePaise)}
            </p>
            <p className="mt-2 text-xs font-medium text-[#475569]">
              Scan the QR code or download it to pay the exact amount using any
              UPI application.
            </p>
          </div>

          {/* QR Code + Download + Recipient Details */}
          <div className="flex flex-col items-center justify-center rounded-xl border border-[#E3EAF2] bg-white p-5">
            {effectiveQrSrc ? (
              <img
                src={effectiveQrSrc}
                alt="Sankalp Abhyasika UPI QR Code"
                className="h-48 w-48 rounded-lg object-contain sm:h-52 sm:w-52"
              />
            ) : (
              <div className="flex h-40 w-40 flex-col items-center justify-center rounded-lg border border-dashed border-[#CBD5E1] text-center text-xs text-[#64748B]">
                <QrCode className="mb-2 h-8 w-8 text-[#94A3B8]" />
                QR not configured
              </div>
            )}

            {effectiveQrSrc ? (
              <button
                type="button"
                onClick={handleDownloadQr}
                disabled={downloadingQr}
                className="mt-3.5 inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#477BC4] bg-[#F4F8FF] px-4 py-2 text-xs font-semibold text-[#477BC4] transition-colors hover:bg-[#E4EDFA] disabled:opacity-60"
              >
                {downloadingQr ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Download QR Code</span>
              </button>
            ) : null}

            <p className="mt-2.5 text-xs font-semibold text-[#29384C]">
              Payee: {recipientName}
            </p>

            {upiId ? (
              <div className="mt-3 flex w-full max-w-xs items-center justify-between gap-2 rounded-xl border border-[#E3EAF2] bg-[#F4F8FF]/60 px-3 py-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-medium text-[#64748B]">
                    UPI ID
                  </p>
                  <code className="block truncate text-xs font-semibold text-[#29384C]">
                    {upiId}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(upiId);
                    setCopiedUpi(true);
                    setTimeout(() => setCopiedUpi(false), 2000);
                  }}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-[#E4EDFA] px-2.5 py-1.5 text-[11px] font-semibold text-[#477BC4]"
                >
                  {copiedUpi ? (
                    <>
                      <Check className="h-3 w-3" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" /> Copy
                    </>
                  )}
                </button>
              </div>
            ) : null}

            {instructions ? (
              <p className="mt-3 text-center text-xs leading-relaxed text-[#64748B]">
                {instructions}
              </p>
            ) : null}
          </div>

          {/* Payment Breakdown Table */}
          {breakdown ? (
            <div className="overflow-hidden rounded-xl border border-[#E3EAF2] bg-white">
              <div className="border-b border-[#E3EAF2] bg-[#F4F8FF]/60 px-4 py-2.5">
                <p className="text-xs font-bold text-[#29384C]">
                  Payment Breakdown
                </p>
              </div>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#E3EAF2] text-[#64748B]">
                    <th className="px-4 py-2 text-left font-semibold">
                      Particulars
                    </th>
                    <th className="px-4 py-2 text-right font-semibold">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3EAF2] text-[#29384C]">
                  <tr>
                    <td className="px-4 py-2.5">Membership Fee</td>
                    <td className="px-4 py-2.5 text-right font-medium">
                      {fmtInr(breakdown.baseFeePaise)}
                    </td>
                  </tr>
                  {(breakdown.extraDays ?? 0) > 0 &&
                  (breakdown.extraChargesPaise ?? 0) > 0 ? (
                    <tr className="bg-[#FFFBEB]/60 text-[#92400E]">
                      <td className="px-4 py-2.5">
                        Extra Days ({breakdown.extraDays} ×{' '}
                        {fmtInr(breakdown.extraDayRatePaise ?? 2333)})
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium">
                        {fmtInr(breakdown.extraChargesPaise ?? 0)}
                      </td>
                    </tr>
                  ) : null}
                  {(breakdown.depositPaise ?? 0) > 0 &&
                  breakdown.admissionType !== 'OLD_ADMISSION' ? (
                    <tr>
                      <td className="px-4 py-2.5">Refundable Deposit</td>
                      <td className="px-4 py-2.5 text-right font-medium">
                        {fmtInr(breakdown.depositPaise ?? 0)}
                      </td>
                    </tr>
                  ) : null}
                  {breakdown.admissionType === 'OLD_ADMISSION' ? (
                    <tr className="bg-[#EFF6FF]/70 text-[#1E40AF]">
                      <td colSpan={2} className="px-4 py-2 text-[11px] font-medium">
                        Admission Type: Old Admission — Refundable deposit
                        already paid (subject to admin verification).
                      </td>
                    </tr>
                  ) : breakdown.admissionType === 'NEW_ADMISSION' ? (
                    <tr>
                      <td className="px-4 py-2.5 text-[#64748B]">
                        Admission Type
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium text-[#29384C]">
                        New Admission
                      </td>
                    </tr>
                  ) : null}
                  {(breakdown.discountPaise ?? 0) > 0 ? (
                    <tr className="text-[#15803D]">
                      <td className="px-4 py-2.5">Discount</td>
                      <td className="px-4 py-2.5 text-right font-medium">
                        -{fmtInr(breakdown.discountPaise ?? 0)}
                      </td>
                    </tr>
                  ) : null}
                  <tr className="bg-[#F4F8FF]/50 font-bold text-[#29384C]">
                    <td className="px-4 py-2.5">Total Payable</td>
                    <td className="px-4 py-2.5 text-right text-[#477BC4]">
                      {fmtInr(totalPayablePaise)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E3EAF2] bg-[#FAF8F4] p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3EAF2] pb-3">
            <div>
              <p className="text-[11px] font-medium text-[#64748B]">
                Payment Method: <strong className="text-[#29384C]">Cash</strong>
              </p>
              <p className="mt-0.5 text-lg font-bold text-[#29384C]">
                Total Payable at Reception: {fmtInr(totalPayablePaise)}
              </p>
            </div>
          </div>
          <p className="mt-3 leading-relaxed text-[#475569]">
            Please pay the total amount at the Sankalp Library reception and
            collect your official payment receipt. Upload the receipt below to
            complete your booking request.
          </p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {method === 'UPI_QR' ? (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#29384C]">
                UTR / Transaction Reference Number (Optional)
              </label>
              <input
                type="text"
                value={transactionRef}
                onChange={(e) => setTransactionRef(e.target.value)}
                placeholder="Enter UTR number, if available."
                className="w-full rounded-xl border border-[#E3EAF2] bg-white px-3.5 py-2.5 text-sm text-[#29384C] outline-none focus:border-[#477BC4]"
              />
            </div>
          ) : (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#29384C]">
                Receipt Number *
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={receiptNumber}
                onChange={(e) => setReceiptNumber(e.target.value)}
                placeholder="Enter reception receipt number"
                className="w-full rounded-xl border border-[#E3EAF2] bg-white px-3.5 py-2.5 text-sm text-[#29384C] outline-none focus:border-[#477BC4]"
              />
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#29384C]">
              Payment Date *
            </label>
            <input
              type="date"
              required
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              className="w-full rounded-xl border border-[#E3EAF2] bg-white px-3.5 py-2.5 text-sm text-[#29384C] outline-none focus:border-[#477BC4]"
            />
          </div>
        </div>

        {/* Receipt / Proof Upload with Preview, Replace & Remove */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#29384C]">
            {method === 'CASH'
              ? 'Upload Cash Payment Receipt (JPG, PNG, WebP, PDF — Max 5 MB) *'
              : 'Upload Payment Screenshot / PDF Proof (Max 5 MB) *'}
          </label>

          {!file ? (
            method === 'CASH' ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#477BC4]/50 bg-[#F4F8FF]/60 px-4 py-5 text-xs font-semibold text-[#477BC4] transition-colors hover:bg-[#E4EDFA]/60">
                  <Upload className="h-4 w-4 shrink-0" />
                  <span>Upload Receipt</span>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,.pdf"
                    className="sr-only"
                    onChange={(e) =>
                      handleFilePick(e.target.files?.[0] ?? null)
                    }
                  />
                </label>

                <button
                  type="button"
                  onClick={() => setCameraOpen(true)}
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#059669]/50 bg-[#ECFDF5]/60 px-4 py-5 text-xs font-semibold text-[#059669] transition-colors hover:bg-[#DCFCE7]/70"
                >
                  <Camera className="h-4 w-4 shrink-0" />
                  <span>Take Photo</span>
                </button>
              </div>
            ) : (
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#477BC4]/50 bg-[#F4F8FF]/60 px-4 py-5 text-xs font-medium text-[#477BC4] hover:bg-[#E4EDFA]/50">
                <Upload className="h-4 w-4" />
                <span>Click to choose receipt / proof file</span>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.pdf"
                  className="sr-only"
                  onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
                />
              </label>
            )
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] p-3">
              <div className="flex items-center gap-3">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Receipt preview"
                    className="h-14 w-14 rounded-lg border border-[#E3EAF2] object-cover"
                  />
                ) : (
                  <span className="flex h-14 w-14 items-center justify-center rounded-lg border border-[#E3EAF2] bg-white text-[#477BC4]">
                    <FileText className="h-6 w-6" />
                  </span>
                )}
                <div className="text-xs">
                  <p className="font-semibold text-[#29384C]">{file.name}</p>
                  <p className="text-[#64748B]">
                    {Math.round(file.size / 1024)} KB
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E3EAF2] bg-white px-3 py-1.5 font-semibold text-[#477BC4] hover:bg-[#F4F8FF]">
                  <RefreshCw className="h-3.5 w-3.5" />
                  Replace
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,.pdf"
                    className="sr-only"
                    onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
                  />
                </label>
                {method === 'CASH' ? (
                  <button
                    type="button"
                    onClick={() => setCameraOpen(true)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 font-semibold text-[#059669] hover:bg-[#DCFCE7]"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Retake Photo
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setFile(null)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 font-semibold text-[#B91C1C]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            </div>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#29384C]">
            Additional Remarks (Optional)
          </label>
          <input
            type="text"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder={
              method === 'CASH'
                ? 'Collected by reception staff'
                : 'Paid via GPay / PhonePe'
            }
            className="w-full rounded-xl border border-[#E3EAF2] bg-white px-3.5 py-2.5 text-sm text-[#29384C] outline-none focus:border-[#477BC4]"
          />
        </div>

        <button
          type="submit"
          disabled={!file || submitting}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#477BC4] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#3A68A9] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <CheckCircle2 className="h-4 w-4" />
          )}
          {submitLabel}
        </button>
      </form>
      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onConfirm={(captured) => handleFilePick(captured)}
      />
    </div>
  );
}
