import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  buildPaymentProofUrl,
  PaymentProofModal,
  PaymentProofPreview,
} from './PaymentProofViewer';

describe('PaymentProofViewer', () => {
  it('builds proof URLs with optional proofId, download flag, and cacheBust', () => {
    expect(buildPaymentProofUrl('pay-1')).toBe(
      '/api/admin/ops/payments/pay-1/proof',
    );
    expect(
      buildPaymentProofUrl('pay-1', 'proof-1', { download: true }),
    ).toBe('/api/admin/ops/payments/pay-1/proof?proofId=proof-1&download=1');
    expect(
      buildPaymentProofUrl('pay-1', 'proof-1', { cacheBust: 2 }),
    ).toBe('/api/admin/ops/payments/pay-1/proof?proofId=proof-1&v=2');
  });

  it('shows "No payment proof uploaded" when no proof exists', () => {
    render(
      <PaymentProofPreview
        paymentId="pay-1"
        proof={null}
        onOpenModal={vi.fn()}
      />,
    );
    expect(screen.getByText('No payment proof uploaded')).toBeInTheDocument();
  });

  it('shows loading state, renders image on load, and shows Retry on error', () => {
    const onOpenModal = vi.fn();
    render(
      <PaymentProofPreview
        paymentId="pay-1"
        proof={{
          id: 'proof-img',
          originalName: 'upi-screenshot.jpg',
          mimeType: 'image/jpeg',
        }}
        onOpenModal={onOpenModal}
      />,
    );

    expect(screen.getByText('Loading payment proof...')).toBeInTheDocument();
    const img = screen.getByAltText('upi-screenshot.jpg');
    fireEvent.load(img);
    expect(screen.getByText('Tap image to zoom full screen')).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Open full-screen payment proof preview',
      }),
    );
    expect(onOpenModal).toHaveBeenCalledTimes(1);

    fireEvent.error(img);
    expect(
      screen.getByText('Unable to load payment proof preview.'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(screen.getByText('Loading payment proof...')).toBeInTheDocument();
  });

  it('renders PDF proof with view, open, and download controls', () => {
    const onOpenModal = vi.fn();
    render(
      <PaymentProofPreview
        paymentId="pay-2"
        proof={{
          id: 'proof-pdf',
          originalName: 'cash-receipt.pdf',
          mimeType: 'application/pdf',
        }}
        onOpenModal={onOpenModal}
      />,
    );

    expect(screen.getByText('cash-receipt.pdf')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Open PDF' }),
    ).toHaveAttribute(
      'href',
      '/api/admin/ops/payments/pay-2/proof?proofId=proof-pdf',
    );
    expect(
      screen.getByRole('link', { name: 'Download Payment Proof' }),
    ).toHaveAttribute(
      'href',
      '/api/admin/ops/payments/pay-2/proof?proofId=proof-pdf&download=1',
    );
  });

  it('supports zoom controls in PaymentProofModal for images', () => {
    const onClose = vi.fn();
    render(
      <PaymentProofModal
        open
        paymentId="pay-1"
        proof={{
          id: 'proof-img',
          originalName: 'upi-screenshot.jpg',
          mimeType: 'image/jpeg',
        }}
        onClose={onClose}
      />,
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(screen.getByText('125%')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
    expect(screen.getByText('100%')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close preview' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
