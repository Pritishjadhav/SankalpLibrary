import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  RefreshCw,
  RotateCcw,
  SwitchCamera,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface CameraCaptureModalProps {
  open: boolean;
  mode?: 'profile' | 'document';
  title?: string;
  onCapture?: (file: File) => void;
  onConfirm?: (file: File) => void;
  onClose: () => void;
}

export function CameraCaptureModal({
  open,
  mode = 'document',
  title,
  onCapture,
  onConfirm,
  onClose,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<'user' | 'environment'>(
    mode === 'profile' ? 'user' : 'environment',
  );
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [capturedImageSize, setCapturedImageSize] = useState<{
    w: number;
    h: number;
  } | null>(null);
  const [cropZoom, setCropZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0); // -0.5 .. 0.5
  const [offsetY, setOffsetY] = useState(0); // -0.5 .. 0.5
  const [processing, setProcessing] = useState(false);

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

  const clearCaptured = useCallback(() => {
    if (capturedUrl) {
      URL.revokeObjectURL(capturedUrl);
    }
    setCapturedUrl(null);
    setCapturedImageSize(null);
    setCropZoom(1);
    setOffsetX(0);
    setOffsetY(0);
  }, [capturedUrl]);

  const startCamera = useCallback(
    async (desiredFacing: 'user' | 'environment') => {
      stopStream();
      setCameraError(null);
      setStarting(true);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setStarting(false);
        setCameraError(
          'Camera is not supported on this browser. Please use the Upload button to select a file from your device.',
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: desiredFacing },
            width: { ideal: mode === 'profile' ? 1080 : 1920 },
            height: { ideal: mode === 'profile' ? 1080 : 1440 },
          },
          audio: false, // Never request microphone access
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        if (navigator.mediaDevices.enumerateDevices) {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = devices.filter((d) => d.kind === 'videoinput');
          setHasMultipleCameras(videoInputs.length > 1);
        }
      } catch (err) {
        const isDenied =
          err instanceof DOMException &&
          (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
        setCameraError(
          isDenied
            ? 'Camera permission was denied. Please allow camera access in your browser settings or use the Upload button instead.'
            : 'Unable to access the camera on this device. Please use the Upload button to select a file instead.',
        );
      } finally {
        setStarting(false);
      }
    },
    [mode, stopStream],
  );

  useEffect(() => {
    if (!open) {
      stopStream();
      clearCaptured();
      return;
    }
    const defaultFacing = mode === 'profile' ? 'user' : 'environment';
    setFacingMode(defaultFacing);
    void startCamera(defaultFacing);

    return () => {
      stopStream();
    };
  }, [open, mode, startCamera, stopStream]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopStream();
        clearCaptured();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, stopStream, clearCaptured]);

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        setCapturedUrl(url);
        setCapturedImageSize({ w: canvas.width, h: canvas.height });
        setCropZoom(1);
        setOffsetX(0);
        setOffsetY(0);
        // Stop camera stream immediately after capturing
        stopStream();
      },
      'image/jpeg',
      0.92,
    );
  };

  const handleRetake = () => {
    clearCaptured();
    void startCamera(facingMode);
  };

  const handleSwitchCamera = () => {
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    void startCamera(next);
  };

  const handleConfirmUsePhoto = async () => {
    if (!capturedUrl) return;
    setProcessing(true);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Failed to load captured image.'));
        el.src = capturedUrl;
      });

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (mode === 'profile') {
        // Crop centered square (circular preview) with zoom & pan offsets
        const outSize = 720;
        canvas.width = outSize;
        canvas.height = outSize;

        const minSide = Math.min(img.width, img.height);
        const cropSize = minSide / cropZoom;
        const maxShiftX = Math.max(0, (img.width - cropSize) / 2);
        const maxShiftY = Math.max(0, (img.height - cropSize) / 2);
        const sx = Math.max(
          0,
          Math.min(
            img.width - cropSize,
            (img.width - cropSize) / 2 - offsetX * maxShiftX * 2,
          ),
        );
        const sy = Math.max(
          0,
          Math.min(
            img.height - cropSize,
            (img.height - cropSize) / 2 - offsetY * maxShiftY * 2,
          ),
        );
        ctx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, outSize, outSize);
      } else {
        // Preserve full document readability, cap max dimension at 1800px
        const maxDim = 1800;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      }

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.88),
      );
      if (!blob) return;

      const filename =
        mode === 'profile'
          ? `profile-photo-${Date.now()}.jpg`
          : `identity-doc-${Date.now()}.jpg`;
      const file = new File([blob], filename, { type: 'image/jpeg' });
      stopStream();
      clearCaptured();
      onCapture?.(file);
      onConfirm?.(file);
    } finally {
      setProcessing(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/80 p-3 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={
        title ||
        (mode === 'profile'
          ? 'Take Profile Photo'
          : 'Take Photo of Cash Receipt')
      }
    >
      <div className="flex max-h-[94dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E3EAF2] px-4 py-3">
          <div>
            <h3 className="text-sm font-bold text-[#29384C]">
              {title ||
                (mode === 'profile'
                  ? 'Take Profile Photo'
                  : 'Take Photo of Cash Receipt')}
            </h3>
            <p className="text-[11px] text-[#64748B]">
              {mode === 'profile'
                ? 'Position your face inside the circular frame.'
                : 'Ensure the complete document is visible, flat, and clearly readable.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopStream();
              clearCaptured();
              onClose();
            }}
            className="cursor-pointer rounded-lg p-1.5 text-[#64748B] hover:bg-[#F8FAFC]"
            aria-label="Close camera"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {cameraError ? (
            <div className="space-y-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-center">
              <p className="text-xs font-medium text-[#B91C1C]">
                {cameraError}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void startCamera(facingMode)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-white px-3.5 py-2 text-xs font-semibold text-[#29384C]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Try Again
                </button>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#477BC4] bg-[#F4F8FF] px-3.5 py-2 text-xs font-semibold text-[#477BC4]">
                  <Camera className="h-3.5 w-3.5" />
                  <span>Open Device Camera</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture={mode === 'profile' ? 'user' : 'environment'}
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) {
                        stopStream();
                        clearCaptured();
                        onCapture?.(f);
                        onConfirm?.(f);
                      }
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    stopStream();
                    clearCaptured();
                    onClose();
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#477BC4] px-3.5 py-2 text-xs font-semibold text-white"
                >
                  Use File Upload Instead
                </button>
              </div>
            </div>
          ) : capturedUrl ? (
            <div className="space-y-4">
              {mode === 'profile' ? (
                <div className="space-y-3">
                  <div className="mx-auto relative h-56 w-56 overflow-hidden rounded-full border-4 border-[#477BC4]/30 bg-[#0F172A] shadow-inner">
                    <img
                      src={capturedUrl}
                      alt="Captured profile preview"
                      style={{
                        transform: `scale(${cropZoom}) translate(${offsetX * 40}%, ${offsetY * 40}%)`,
                      }}
                      className="h-full w-full object-cover transition-transform"
                    />
                  </div>
                  <div className="space-y-2 rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] p-3">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#29384C]">
                      <span className="font-semibold">Crop &amp; Zoom</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setCropZoom((z) =>
                              Math.max(1, Number((z - 0.15).toFixed(2))),
                            )
                          }
                          className="cursor-pointer rounded border border-[#E3EAF2] bg-white p-1"
                          aria-label="Zoom out photo"
                        >
                          <ZoomOut className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[40px] text-center font-semibold">
                          {cropZoom.toFixed(1)}x
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setCropZoom((z) =>
                              Math.min(2.5, Number((z + 0.15).toFixed(2))),
                            )
                          }
                          className="cursor-pointer rounded border border-[#E3EAF2] bg-white p-1"
                          aria-label="Zoom in photo"
                        >
                          <ZoomIn className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCropZoom(1);
                            setOffsetX(0);
                            setOffsetY(0);
                          }}
                          className="cursor-pointer rounded border border-[#E3EAF2] bg-white p-1"
                          aria-label="Reset crop"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {cropZoom > 1 && capturedImageSize ? (
                      <div className="grid grid-cols-2 gap-2 text-[11px] text-[#64748B]">
                        <label className="flex flex-col gap-1">
                          <span>Horizontal Adjust</span>
                          <input
                            type="range"
                            min={-0.5}
                            max={0.5}
                            step={0.05}
                            value={offsetX}
                            onChange={(e) => setOffsetX(Number(e.target.value))}
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span>Vertical Adjust</span>
                          <input
                            type="range"
                            min={-0.5}
                            max={0.5}
                            step={0.05}
                            value={offsetY}
                            onChange={(e) => setOffsetY(Number(e.target.value))}
                          />
                        </label>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : (
                <div className="overflow-hidden rounded-xl border border-[#E3EAF2] bg-[#0F172A]">
                  <img
                    src={capturedUrl}
                    alt="Captured identity document preview"
                    className="max-h-[55dvh] w-full object-contain"
                  />
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={handleRetake}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-white px-4 py-2 text-xs font-semibold text-[#29384C] hover:bg-[#F8FAFC]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retake Photo
                </button>
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => void handleConfirmUsePhoto()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#477BC4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3666AB] disabled:opacity-60"
                >
                  <Check className="h-3.5 w-3.5" />
                  {processing ? 'Processing...' : 'Use Photo'}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="relative overflow-hidden rounded-xl bg-[#0F172A]">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full object-cover ${
                    mode === 'profile' ? 'aspect-square' : 'aspect-[4/3]'
                  }`}
                />
                {mode === 'profile' ? (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="h-52 w-52 rounded-full border-2 border-dashed border-white/80 shadow-[0_0_0_9999px_rgba(15,23,42,0.35)]" />
                  </div>
                ) : (
                  <div className="pointer-events-none absolute inset-4 rounded-xl border-2 border-dashed border-white/80" />
                )}
                {starting ? (
                  <div className="absolute inset-0 flex items-center justify-center bg-[#0F172A]/60 text-xs font-medium text-white">
                    Starting camera...
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {hasMultipleCameras ? (
                  <button
                    type="button"
                    onClick={handleSwitchCamera}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-white px-3.5 py-2 text-xs font-semibold text-[#29384C] hover:bg-[#F8FAFC]"
                  >
                    <SwitchCamera className="h-4 w-4 text-[#477BC4]" />
                    Switch Camera
                  </button>
                ) : (
                  <span className="text-[11px] text-[#64748B]">
                    {facingMode === 'user' ? 'Front Camera' : 'Rear Camera'}
                  </span>
                )}

                <button
                  type="button"
                  disabled={starting}
                  onClick={handleCaptureFrame}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#477BC4] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#3666AB] disabled:opacity-60"
                >
                  <Camera className="h-4 w-4" />
                  Capture Photo
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
