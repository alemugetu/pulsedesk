/**
 * Unit tests for PlatformBillingLedgerCard.
 * Startup Capability 04 — Phase 04D: Payment Verification & Reconciliation.
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as platformBillingApi from '../api/platformBillingApi';
import { PlatformBillingLedgerCard } from '../components/PlatformBillingLedgerCard';
import type { PaymentReconciliationSummary, PlatformPaymentTransaction } from '../types/billing.types';

vi.mock('../api/platformBillingApi');

const mockTransactions: PlatformPaymentTransaction[] = [
  {
    id: 'tx-01',
    organization_id: 'org-01',
    organization_name: 'Alpha Tech',
    organization_slug: 'alpha-tech',
    gateway_reference: '',
    tx_ref: 'PD-TX-ALPHA-01',
    plan_name: 'Enterprise Plus',
    plan_code: 'enterprise_plus',
    billing_cycle: 'YEARLY',
    payment_type: 'SUBSCRIPTION_NEW',
    payment_method_type: 'BANK_TRANSFER',
    payment_method_name: 'Commercial Bank of Ethiopia (CBE)',
    amount: '45000.00',
    currency: 'ETB',
    status: 'PENDING',
    status_display: 'Pending',
    bank_reference: 'CBE-990011',
    receipt_url: '/receipts/tx-01.pdf',
    receipt_original_name: 'alpha_slip.pdf',
    receipt_uploaded_at: '2026-10-10T10:00:00Z',
    paid_at: null,
    created_at: '2026-10-10T09:30:00Z',
    invoice_number: null,
  },
  {
    id: 'tx-02',
    organization_id: 'org-02',
    organization_name: 'Beta Logistics',
    organization_slug: 'beta-logistics',
    gateway_reference: 'CHAPAREF123',
    tx_ref: 'PD-TX-BETA-02',
    plan_name: 'Growth Pro',
    plan_code: 'growth_pro',
    billing_cycle: 'MONTHLY',
    payment_type: 'SUBSCRIPTION_NEW',
    payment_method_type: 'CHAPA',
    payment_method_name: 'Chapa Direct',
    amount: '2500.00',
    currency: 'ETB',
    status: 'SUCCESSFUL',
    status_display: 'Successful',
    bank_reference: 'CHAPAREF123',
    receipt_url: null,
    paid_at: '2026-10-09T15:00:00Z',
    created_at: '2026-10-09T14:55:00Z',
    invoice_number: 'INV-2026-0045',
  },
];

const mockReconciliation: PaymentReconciliationSummary = {
  total_revenue: 2500.0,
  currency: 'ETB',
  total_transactions: 2,
  pending_count: 1,
  successful_count: 1,
  rejected_count: 0,
  failed_count: 0,
  cancelled_count: 0,
  channels: [
    { method_type: 'BANK_TRANSFER', count: 1, revenue: 0 },
    { method_type: 'CHAPA', count: 1, revenue: 2500.0 },
  ],
};

function createTestWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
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

describe('PlatformBillingLedgerCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(platformBillingApi.getPlatformTransactions).mockResolvedValue(mockTransactions);
    vi.mocked(platformBillingApi.getPlatformReconciliationSummary).mockResolvedValue(mockReconciliation);
    vi.mocked(platformBillingApi.getPlatformTransactionDetail).mockImplementation((id) => {
      const match = mockTransactions.find((tx) => tx.id === id) || mockTransactions[0];
      return Promise.resolve({
        ...match,
        receipt_content_type: 'application/pdf',
        receipt_size: 1024,
        failure_reason: '',
        notes: '',
        initiated_by_name: 'Alpha Admin',
        verified_by_name: null,
        verified_at: null,
        metadata: {},
        invoice: null,
        updated_at: match.created_at,
      });
    });
  });

  it('renders reconciliation metrics and transaction ledger rows', async () => {
    render(<PlatformBillingLedgerCard />, { wrapper: createTestWrapper() });

    await waitFor(() => {
      expect(screen.getByText('Alpha Tech')).toBeInTheDocument();
    });

    expect(screen.getByText('Platform Billing & Payment Transactions')).toBeInTheDocument();
    expect(screen.getByText('Beta Logistics')).toBeInTheDocument();
    expect(screen.getByText('PD-TX-ALPHA-01')).toBeInTheDocument();
    expect(screen.getByText('PD-TX-BETA-02')).toBeInTheDocument();

    // Verify reconciliation summary statistics
    expect(screen.getByText('Settled Revenue')).toBeInTheDocument();
    expect(screen.getAllByText(/2,500 ETB/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Pending Verification')).toBeInTheDocument();
  });

  it('opens review modal when clicking Review on a pending transaction', async () => {
    render(<PlatformBillingLedgerCard />, { wrapper: createTestWrapper() });

    await waitFor(() => {
      expect(screen.getByText('Alpha Tech')).toBeInTheDocument();
    });

    const reviewButton = screen.getByRole('button', { name: /review/i });
    expect(reviewButton).toBeInTheDocument();

    fireEvent.click(reviewButton);

    await waitFor(() => {
      expect(screen.getByText('Payment Verification & Audit Review')).toBeInTheDocument();
    });
    expect(screen.getAllByText('CBE-990011').length).toBeGreaterThanOrEqual(1);
  });
});
