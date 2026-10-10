/**
 * Unit tests for Startup Capability 04 — Phase 04C: Receipt Upload Modal.
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as billingApi from '../api/billingApi';
import { ReceiptUploadModal } from '../components/ReceiptUploadModal';
import type { PaymentTransaction, PaymentTransactionDetail } from '../types/billing.types';

vi.mock('../api/billingApi');

const mockPendingTx: PaymentTransaction = {
  id: 'tx-pending-123',
  tx_ref: 'PD-TX-202610-PENDING1',
  plan_name: 'Growth Pro',
  plan_code: 'growth_pro',
  billing_cycle: 'MONTHLY',
  payment_type: 'SUBSCRIPTION_NEW',
  payment_method_type: 'BANK_TRANSFER',
  payment_method_name: 'Commercial Bank of Ethiopia (CBE)',
  amount: '1500.00',
  currency: 'ETB',
  status: 'PENDING',
  status_display: 'Pending',
  bank_reference: '',
  receipt_url: null,
  paid_at: null,
  created_at: '2026-10-10T12:00:00Z',
  invoice_number: null,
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

describe('ReceiptUploadModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders modal with transaction reference and plan information', () => {
    render(
      <ReceiptUploadModal
        isOpen={true}
        onClose={vi.fn()}
        organizationId="org-123"
        transaction={mockPendingTx}
      />,
      { wrapper: createTestWrapper() }
    );

    expect(screen.getByText('Upload Payment Receipt')).toBeInTheDocument();
    expect(screen.getByText('PD-TX-202610-PENDING1')).toBeInTheDocument();
    expect(screen.getByText(/Growth Pro — 1,500 ETB/)).toBeInTheDocument();
    expect(screen.getByText('Commercial Bank of Ethiopia (CBE)')).toBeInTheDocument();
  });

  it('rejects invalid file formats and alerts the user', () => {
    render(
      <ReceiptUploadModal
        isOpen={true}
        onClose={vi.fn()}
        organizationId="org-123"
        transaction={mockPendingTx}
      />,
      { wrapper: createTestWrapper() }
    );

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).not.toBeNull();

    const invalidFile = new File(['text content'], 'statement.txt', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [invalidFile] } });

    expect(
      screen.getByText('Invalid file type. Please upload a PDF, PNG, JPG, or WEBP slip.')
    ).toBeInTheDocument();
  });

  it('successfully uploads valid PDF receipt slip and displays success message', async () => {
    const mockDetail: PaymentTransactionDetail = {
      ...mockPendingTx,
      receipt_url: '/api/v1/organizations/org-123/billing/transactions/tx-pending-123/receipt/',
      receipt_original_name: 'deposit_slip.pdf',
      receipt_uploaded_at: '2026-10-10T14:30:00Z',
      gateway_reference: '',
      failure_reason: '',
      notes: '',
      initiated_by_name: 'Test User',
      verified_by_name: null,
      verified_at: null,
      metadata: {},
    };

    vi.mocked(billingApi.uploadPaymentReceipt).mockResolvedValue(mockDetail);

    render(
      <ReceiptUploadModal
        isOpen={true}
        onClose={vi.fn()}
        organizationId="org-123"
        transaction={mockPendingTx}
      />,
      { wrapper: createTestWrapper() }
    );

    // Select valid PDF file
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const validFile = new File(['pdf dummy content'], 'deposit_slip.pdf', {
      type: 'application/pdf',
    });
    fireEvent.change(fileInput, { target: { files: [validFile] } });

    // Fill in bank reference
    const refInput = screen.getByPlaceholderText('e.g. FT261019ABCD or TX123456');
    fireEvent.change(refInput, { target: { value: 'FT99887766' } });

    // Click submit
    const submitBtn = screen.getByRole('button', { name: /attach receipt/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(billingApi.uploadPaymentReceipt).toHaveBeenCalledWith(
        'org-123',
        'tx-pending-123',
        expect.objectContaining({
          receipt_file: validFile,
          bank_reference: 'FT99887766',
        })
      );
    });

    // Verify success banner appears
    await waitFor(() => {
      expect(screen.getByText('Receipt Attached Successfully')).toBeInTheDocument();
    });
  });
});
