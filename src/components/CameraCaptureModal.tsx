import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Check, RefreshCw, Trash2, Upload, X } from 'lucide-react';

interface CameraCaptureModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (file: File) => void;
}

const MAX_DIMENSION = 1920;
const MAX_BYTES = 5 * 1024 * 1024;

async function canvasToCompressedJpeg(
  canvas: HTMLCanvasElement,
): Promise<Blob | null> {
  for (const quality of [0.88, 0.76, 0.62, 0.5]) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality),
    );
    if (blob && blob.size <= MAX_BYTES) {
      return blob;
    }
  }
  return null;
}

export function CameraCaptureModal({
  open,
  onClose,
  onConfirm,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    stopStream();
    setCameraError(null);
    setStarting(true);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setStarting(false);
      setCameraError(
        'Direct camera access is not supported in this browser. Please use Upload Receipt or the camera file picker below.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1440 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
    } catch {
      setCameraError(
        'Camera permission was denied or no camera was found. You can allow camera access or use Upload Receipt instead.',
      );
    } finally {
      setStarting(false);
    }
  }, [stopStream]);

  useEffect(() => {
    if (!open) {
      stopStream();
      if (capturedUrl) URL.revokeObjectURL(capturedUrl);
      setCapturedBlob(null);
      setCapturedUrl(null);
      setCameraError(null);
      return;
    }
    void startCamera();
    return () => {
      stopStream();
    };
  }, [open, startCamera, stopStream]);

  useEffect(() => {
    return () => {
      if (capturedUrl) URL.revokeObjectURL(capturedUrl);
    };
  }, [capturedUrl]);

  if (!open) return null;

  const handleCapture = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    let width = video.videoWidth;
    let height = video.videoHeight;
    if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
      const scale = MAX_DIMENSION / Math.max(width, height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);

    const blob = await canvasToCompressedJpeg(canvas);
    stopStream();

    if (!blob) {
      setCameraError(
        'Captured image exceeds 5 MB limit. Please try again or use Upload Receipt.',
      );
      return;
    }

    if (capturedUrl) URL.revokeObjectURL(capturedUrl);
    setCapturedBlob(blob);
    setCapturedUrl(URL.createObjectURL(blob));
  };

  const handleRetake = () => {
    if (capturedUrl) URL.revokeObjectURL(capturedUrl);
    setCapturedBlob(null);
    setCapturedUrl(null);
    void startCamera();
  };

  const handleUsePhoto = () => {
    if (!capturedBlob) return;
    const file = new File(
      [capturedBlob],
      `cash-receipt-${Date.now()}.jpg`,
      { type: 'image/jpeg' },
    );
    onConfirm(file);
    onClose();
  };

  const handleRemovePhoto = () => {
    if (capturedUrl) URL.revokeObjectURL(capturedUrl);
    setCapturedBlob(null);
    setCapturedUrl(null);
    stopStream();
    onClose();
  };

  const handleFallbackFile = (picked: File | null) => {
    if (!picked) return;
    onConfirm(picked);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="camera-capture-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#E3EAF2] bg-white p-5 shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E3EAF2] pb-3">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-[#477BC4]" />
            <h3
              id="camera-capture-title"
              className="text-sm font-bold text-[#29384C]"
            >
              Take Photo of Cash Receipt
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            aria-label="Close camera"
            className="cursor-pointer rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4">
          {capturedUrl ? (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-xl border border-[#E3EAF2] bg-[#F8FAFC]">
                <img
                  src={capturedUrl}
                  alt="Captured cash receipt preview"
                  className="max-h-80 w-full object-contain"
                />
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2 text-xs font-semibold text-[#B91C1C]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove Photo</span>
                </button>
                <button
                  type="button"
                  onClick={handleRetake}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-white px-3.5 py-2 text-xs font-semibold text-[#29384C] hover:bg-[#F8FAFC]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Retake Photo</span>
                </button>
                <button
                  type="button"
                  onClick={handleUsePhoto}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Use Photo</span>
                </button>
              </div>
            </div>
          ) : cameraError ? (
            <div className="space-y-4 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-xs text-[#92400E]">
              <p>{cameraError}</p>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#477BC4] px-3.5 py-2 font-semibold text-white hover:bg-[#3A68A9]">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Choose / Capture Image</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="sr-only"
                    onChange={(e) =>
                      handleFallbackFile(e.target.files?.[0] ?? null)
                    }
                  />
                </label>
                <button
                  type="button"
                  onClick={onClose}
                  className="cursor-pointer rounded-xl border border-[#E3EAF2] bg-white px-3.5 py-2 font-semibold text-[#29384C]"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="relative overflow-hidden rounded-xl border border-[#E3EAF2] bg-black">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="max-h-80 w-full object-contain"
                />
                {starting ? (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-xs font-medium text-white">
                    Opening camera...
                  </div>
                ) : null}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    stopStream();
                    onClose();
                  }}
                  className="cursor-pointer rounded-xl border border-[#E3EAF2] bg-white px-4 py-2 text-xs font-semibold text-[#29384C]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={starting}
                  onClick={() => void handleCapture()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#477BC4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3A68A9] disabled:opacity-50"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>Capture Photo</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
