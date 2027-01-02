import '@testing-library/jest-dom/vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IdentityDocumentSection } from './IdentityDocumentSection';

const scanMock = vi.fn();

vi.mock('../utils/documentOcr', () => ({
  compressImageFileIfNeeded: async (file: File) => file,
  scanIdentityDocumentInBrowser: (...args: unknown[]) => scanMock(...args),
}));

describe('IdentityDocumentSection camera capture and OCR scan', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (!URL.createObjectURL) {
      URL.createObjectURL = vi.fn(() => 'blob:mock-preview');
    } else {
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-preview');
    }
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn();
    } else {
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    }
  });

  it('completes camera capture scan and uploads without unexpected AbortController cancellation', async () => {
    scanMock.mockImplementation(
      async (
        _files: File[],
        _onProgress?: unknown,
        signal?: AbortSignal,
      ) => {
        await new Promise((r) => setTimeout(r, 20));
        if (signal?.aborted) {
          throw new DOMException('Scan cancelled', 'AbortError');
        }
        return {
          detectionStatus: 'DETECTED',
          detectedType: 'Aadhaar Card',
          confidence: 0.9,
          matchedIndicators: ['UIDAI', 'Aadhaar'],
        };
      },
    );

    const onUploadFile = vi.fn().mockResolvedValue(undefined);
    const onUpdateIdMeta = vi.fn();
    const cameraFile = new File(['fake-jpg'], 'identity-doc-1.jpg', {
      type: 'image/jpeg',
    });

    render(
      <IdentityDocumentSection
        idFront={null}
        idBack={null}
        idProofType=""
        idProofName=""
        uploadProgress={{ ID_FRONT: null, ID_BACK: null }}
        onUploadFile={onUploadFile}
        onRemoveFile={vi.fn()}
        onOpenCamera={vi.fn()}
        onUpdateIdMeta={onUpdateIdMeta}
        pendingCameraFile={{ kind: 'ID_FRONT', file: cameraFile }}
        onClearPendingCameraFile={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(onUploadFile).toHaveBeenCalledWith('ID_FRONT', cameraFile, {
        idProofType: 'Aadhaar Card',
        idProofName: undefined,
        idDetectionStatus: 'DETECTED',
      });
    });

    expect(
      screen.queryByText(/Document check cancelled/i),
    ).not.toBeInTheDocument();
  });

  it('rejects invalid documents from camera capture without uploading', async () => {
    scanMock.mockResolvedValueOnce({
      detectionStatus: 'INVALID',
      detectedType: null,
      confidence: 0,
      matchedIndicators: ['Payment receipt'],
    });

    const onUploadFile = vi.fn();
    const cameraFile = new File(['receipt'], 'receipt.jpg', {
      type: 'image/jpeg',
    });

    render(
      <IdentityDocumentSection
        idFront={null}
        idBack={null}
        idProofType=""
        idProofName=""
        uploadProgress={{ ID_FRONT: null, ID_BACK: null }}
        onUploadFile={onUploadFile}
        onRemoveFile={vi.fn()}
        onOpenCamera={vi.fn()}
        onUpdateIdMeta={vi.fn()}
        pendingCameraFile={{ kind: 'ID_FRONT', file: cameraFile }}
        onClearPendingCameraFile={vi.fn()}
      />,
    );

    expect(
      await screen.findByText('Invalid Identity Document'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'The uploaded document is not a supported identity proof. Please upload a valid identity document.',
      ),
    ).toBeInTheDocument();
    expect(onUploadFile).not.toHaveBeenCalled();
  });

  it('shows Unable to Identify Document without manual selection or Confirm & Upload for uncertain scans', async () => {
    scanMock.mockResolvedValueOnce({
      detectionStatus: 'UNCERTAIN',
      detectedType: null,
      confidence: 0.2,
      matchedIndicators: [],
    });

    const onUploadFile = vi.fn();
    const randomPhoto = new File(['random'], 'screen.jpg', {
      type: 'image/jpeg',
    });

    render(
      <IdentityDocumentSection
        idFront={null}
        idBack={null}
        idProofType=""
        idProofName=""
        uploadProgress={{ ID_FRONT: null, ID_BACK: null }}
        onUploadFile={onUploadFile}
        onRemoveFile={vi.fn()}
        onOpenCamera={vi.fn()}
        onUpdateIdMeta={vi.fn()}
        pendingCameraFile={{ kind: 'ID_FRONT', file: randomPhoto }}
        onClearPendingCameraFile={vi.fn()}
      />,
    );

    expect(
      await screen.findByText('Unable to Identify Document'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Upload Again/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Retake Photo/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Scan Again/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Confirm & Upload/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Select document type/i)).not.toBeInTheDocument();
    expect(onUploadFile).not.toHaveBeenCalled();
  });
});
