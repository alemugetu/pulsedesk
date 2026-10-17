/**
 * Unit tests for Startup Capability 04 — Phase 04D: Payment Review & Verification Modal.
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as platformBillingApi from '../api/platformBillingApi';
import { PaymentReviewModal } from '../components/PaymentReviewModal';
import type { PaymentTransactionDetail, PlatformPaymentTransaction } from '../types/billing.types';

vi.mock('../api/platformBillingApi');

const mockPendingTx: PlatformPaymentTransaction = {
  id: 'tx-platform-review-1',
  organization_id: 'org-tenant-1',
  organization_name: 'Acme Ethiopia Corp',
  organization_slug: 'acme-corp',
  gateway_reference: '',
  tx_ref: 'PD-TX-202610-ACME-01',
  plan_name: 'Growth Pro',
  plan_code: 'growth_pro',
  billing_cycle: 'YEARLY',
  payment_type: 'SUBSCRIPTION_NEW',
  payment_method_type: 'BANK_TRANSFER',
  payment_method_name: 'Commercial Bank of Ethiopia (CBE)',
  amount: '15000.00',
  currency: 'ETB',
  status: 'PENDING',
  status_display: 'Pending',
  bank_reference: 'CBE-FT-88991122',
  receipt_url: '/api/v1/platform/billing/transactions/tx-platform-review-1/receipt/',
  receipt_original_name: 'cbe_slip.pdf',
  receipt_uploaded_at: '2026-10-10T12:00:00Z',
  paid_at: null,
  created_at: '2026-10-10T11:00:00Z',
  invoice_number: null,
};

const mockDetail: PaymentTransactionDetail = {
  ...mockPendingTx,
  failure_reason: '',
  notes: 'Initial invoice notes',
  receipt_content_type: 'application/pdf',
  receipt_size: 1024,
  initiated_by_name: 'Test Tenant Admin',
  verified_by_name: null,
  verified_at: null,
  metadata: {},
  invoice: null,
  updated_at: '2026-10-10T11:00:00Z',
};

function createTestWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        {children}
      </QueryClientProvider>
    );
  };
}

describe('PaymentReviewModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(platformBillingApi.getPlatformTransactionDetail).mockResolvedValue(mockDetail);
  });

  it('renders modal with organization, plan, amount, and reference details', () => {
    render(
      <PaymentReviewModal
        isOpen={true}
        onClose={vi.fn()}
        transaction={mockPendingTx}
      />,
      { wrapper: createTestWrapper() }
    );

    expect(screen.getByText('Payment Verification & Audit Review')).toBeInTheDocument();
    expect(screen.getByText('PD-TX-202610-ACME-01')).toBeInTheDocument();
    expect(screen.getByText('Acme Ethiopia Corp')).toBeInTheDocument();
    expect(screen.getByText(/15,000 ETB/)).toBeInTheDocument();
    expect(screen.getByText(/Growth Pro \(yearly\)/)).toBeInTheDocument();
    expect(screen.getByText('CBE-FT-88991122')).toBeInTheDocument();
    expect(screen.getByText('cbe_slip.pdf')).toBeInTheDocument();
  });

  it('allows opening approval confirmation and submitting approval with admin notes', async () => {
    const mockApprove = vi.mocked(platformBillingApi.approvePlatformTransaction);
    mockApprove.mockResolvedValueOnce({
      ...mockDetail,
      status: 'SUCCESSFUL',
      status_display: 'Successful',
      paid_at: '2026-10-10T14:00:00Z',
      invoice_number: 'INV-2026-0001',
    });

    const onClose = vi.fn();

    render(
      <PaymentReviewModal
        isOpen={true}
        onClose={onClose}
        transaction={mockPendingTx}
      />,
      { wrapper: createTestWrapper() }
    );

    // Click "Approve Payment" button
    const approveBtn = screen.getByRole('button', { name: /approve payment/i });
    fireEvent.click(approveBtn);

    // Verify approval confirmation text is shown
    expect(
      screen.getByText('Confirm Payment Verification & Subscription Activation')
    ).toBeInTheDocument();

    // Fill optional verification note
    const notesInput = screen.getByPlaceholderText(/verified funds deposited/i);
    fireEvent.change(notesInput, { target: { value: 'Verified in bank portal' } });

    // Submit confirmation
    const confirmBtn = screen.getByRole('button', { name: /confirm & activate/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(mockApprove).toHaveBeenCalledWith('tx-platform-review-1', {
        notes: 'Verified in bank portal',
      });
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('allows switching to rejection mode, enforces rejection reason, and calls reject API', async () => {
    const mockReject = vi.mocked(platformBillingApi.rejectPlatformTransaction);
    mockReject.mockResolvedValueOnce({
      ...mockDetail,
      status: 'REJECTED',
      status_display: 'Rejected',
    });

    const onClose = vi.fn();

    render(
      <PaymentReviewModal
        isOpen={true}
        onClose={onClose}
        transaction={mockPendingTx}
      />,
      { wrapper: createTestWrapper() }
    );

    // Click "Reject" button
    const rejectBtn = screen.getByRole('button', { name: /^reject$/i });
    fireEvent.click(rejectBtn);

    expect(screen.getByText('Reject Payment Transaction')).toBeInTheDocument();

    const reasonInput = screen.getByPlaceholderText(/deposit slip illegible/i);
    fireEvent.change(reasonInput, { target: { value: 'Slip amount does not match invoice' } });

    const confirmRejectBtn = screen.getByRole('button', { name: /confirm rejection/i });
    fireEvent.click(confirmRejectBtn);

    await waitFor(() => {
      expect(mockReject).toHaveBeenCalledWith('tx-platform-review-1', {
        rejection_reason: 'Slip amount does not match invoice',
        notes: undefined,
      });
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('displays error message when approval mutation fails', async () => {
    const mockApprove = vi.mocked(platformBillingApi.approvePlatformTransaction);
    mockApprove.mockRejectedValueOnce({
      detail: 'A transaction with this bank reference has already been approved.',
    });

    render(
      <PaymentReviewModal
        isOpen={true}
        onClose={vi.fn()}
        transaction={mockPendingTx}
      />,
      { wrapper: createTestWrapper() }
    );

    fireEvent.click(screen.getByRole('button', { name: /approve payment/i }));
    fireEvent.click(screen.getByRole('button', { name: /confirm & activate/i }));

    await waitFor(() => {
      expect(
        screen.getByText('A transaction with this bank reference has already been approved.')
      ).toBeInTheDocument();
    });
  });

  it('allows inspecting receipt slip and toggling inline preview', async () => {
    const mockRevoke = vi.fn();
    vi.mocked(platformBillingApi.getPlatformReceiptBlob).mockResolvedValueOnce({
      objectUrl: 'blob:http://localhost:5173/test-blob-uuid',
      mimeType: 'image/png',
      revoke: mockRevoke,
    });

    render(
      <PaymentReviewModal
        isOpen={true}
        onClose={vi.fn()}
        transaction={mockPendingTx}
      />,
      { wrapper: createTestWrapper() }
    );

    const inspectBtn = screen.getByRole('button', { name: /inspect slip/i });
    fireEvent.click(inspectBtn);

    await waitFor(() => {
      expect(platformBillingApi.getPlatformReceiptBlob).toHaveBeenCalledWith('tx-platform-review-1');
      expect(screen.getByText('Receipt Slip Preview')).toBeInTheDocument();
      expect(screen.getByAltText('Bank Receipt Slip')).toBeInTheDocument();
    });

    // Toggle hide slip
    const hideBtn = screen.getByRole('button', { name: /hide slip/i });
    fireEvent.click(hideBtn);

    await waitFor(() => {
      expect(mockRevoke).toHaveBeenCalled();
      expect(screen.queryByText('Receipt Slip Preview')).not.toBeInTheDocument();
    });
  });

  it('allows triggering receipt slip download', async () => {
    const mockDownload = vi.mocked(platformBillingApi.downloadPlatformReceipt);
    mockDownload.mockResolvedValueOnce();

    render(
      <PaymentReviewModal
        isOpen={true}
        onClose={vi.fn()}
        transaction={mockPendingTx}
      />,
      { wrapper: createTestWrapper() }
    );

    const downloadBtn = screen.getByTitle('Download receipt file');
    fireEvent.click(downloadBtn);

    await waitFor(() => {
      expect(mockDownload).toHaveBeenCalledWith('tx-platform-review-1', 'cbe_slip.pdf');
    });
  });
});
