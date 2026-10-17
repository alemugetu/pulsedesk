/**
 * Unit tests for Startup Capability 04 — Phase 04A: Billing & Payment Operations Foundation.
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as billingApi from '../api/billingApi';
import { BillingHistoryCard } from '../components/BillingHistoryCard';
import type { PaymentMethodConfig, PaymentTransaction } from '../types/billing.types';

vi.mock('../api/billingApi');

const mockTransactions: PaymentTransaction[] = [
  {
    id: 'tx-1234',
    tx_ref: 'PD-TX-202610-A1B2C3D4',
    plan_name: 'Professional Plan',
    plan_code: 'pro',
    billing_cycle: 'MONTHLY',
    payment_type: 'SUBSCRIPTION_NEW',
    payment_method_type: 'BANK_TRANSFER',
    payment_method_name: 'Commercial Bank of Ethiopia (CBE)',
    amount: '1500.00',
    currency: 'ETB',
    status: 'SUCCESSFUL',
    status_display: 'Successful',
    paid_at: '2026-10-10T12:00:00Z',
    created_at: '2026-10-10T11:45:00Z',
    invoice_number: 'INV-202610-0001',
  },
  {
    id: 'tx-5678',
    tx_ref: 'PD-TX-202610-E5F6G7H8',
    plan_name: 'Enterprise Plan',
    plan_code: 'enterprise',
    billing_cycle: 'YEARLY',
    payment_type: 'SUBSCRIPTION_UPGRADE',
    payment_method_type: 'CHAPA',
    payment_method_name: 'Chapa Online Gateway',
    amount: '35000.00',
    currency: 'ETB',
    status: 'PENDING',
    status_display: 'Pending',
    paid_at: null,
    created_at: '2026-10-10T13:00:00Z',
    invoice_number: null,
  },
];

const mockMethods: PaymentMethodConfig[] = [
  {
    id: 'method-1',
    code: 'cbe',
    name: 'Commercial Bank of Ethiopia (CBE)',
    method_type: 'BANK_TRANSFER',
    method_type_display: 'Bank Transfer',
    account_name: 'PulseDesk Technologies PLC',
    account_number: '1000123456789',
    instructions: 'Deposit or transfer to CBE account 1000123456789.',
    is_active: true,
    display_order: 1,
    metadata: {},
  },
];

function createTestWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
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

describe('BillingHistoryCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(billingApi.getAvailablePlans).mockResolvedValue([]);
  });

  it('renders billing transactions table with amounts, references and statuses', async () => {
    vi.mocked(billingApi.getBillingHistory).mockResolvedValue(mockTransactions);
    vi.mocked(billingApi.getPaymentMethods).mockResolvedValue(mockMethods);

    render(<BillingHistoryCard organizationId="org-123" />, {
      wrapper: createTestWrapper(),
    });

    // Verify Title
    expect(screen.getByText('Billing & Payment History')).toBeInTheDocument();

    // Verify transactions appear
    await waitFor(() => {
      expect(screen.getByText('PD-TX-202610-A1B2C3D4')).toBeInTheDocument();
      expect(screen.getByText('PD-TX-202610-E5F6G7H8')).toBeInTheDocument();
    });

    // Verify amounts formatted in ETB
    expect(screen.getByText('1,500 ETB')).toBeInTheDocument();
    expect(screen.getByText('35,000 ETB')).toBeInTheDocument();

    // Verify status badges
    expect(screen.getByText('Paid')).toBeInTheDocument();
    expect(screen.getAllByText('Pending').length).toBeGreaterThanOrEqual(2);

    // Verify invoice number
    expect(screen.getByText('INV-202610-0001')).toBeInTheDocument();
  });

  it('renders empty state when no transactions exist', async () => {
    vi.mocked(billingApi.getBillingHistory).mockResolvedValue([]);
    vi.mocked(billingApi.getPaymentMethods).mockResolvedValue(mockMethods);

    render(<BillingHistoryCard organizationId="org-empty" />, {
      wrapper: createTestWrapper(),
    });

    await waitFor(() => {
      expect(screen.getByText('No billing transactions recorded')).toBeInTheDocument();
    });
  });

  it('opens payment methods modal when clicking Bank & Payment Details button', async () => {
    vi.mocked(billingApi.getBillingHistory).mockResolvedValue(mockTransactions);
    vi.mocked(billingApi.getPaymentMethods).mockResolvedValue(mockMethods);

    render(<BillingHistoryCard organizationId="org-123" />, {
      wrapper: createTestWrapper(),
    });

    const bankDetailsBtn = screen.getByRole('button', {
      name: /Bank & Payment Details/i,
    });
    fireEvent.click(bankDetailsBtn);

    await waitFor(() => {
      expect(
        screen.getByText('Payment Options & Transfer Instructions')
      ).toBeInTheDocument();
      expect(screen.getByText('1000123456789')).toBeInTheDocument();
    });
  });

  it('opens payment detail modal when clicking View action', async () => {
    vi.mocked(billingApi.getBillingHistory).mockResolvedValue(mockTransactions);
    vi.mocked(billingApi.getPaymentTransactionDetail).mockResolvedValue({
      ...mockTransactions[0],
      gateway_reference: 'GW-REF-999',
      failure_reason: '',
      notes: 'Test note',
      initiated_by_name: 'John Doe',
      verified_by_name: 'Admin Staff',
      verified_at: '2026-10-10T12:00:00Z',
      metadata: {},
    });

    render(<BillingHistoryCard organizationId="org-123" />, {
      wrapper: createTestWrapper(),
    });

    await waitFor(() => {
      expect(screen.getByText('PD-TX-202610-A1B2C3D4')).toBeInTheDocument();
    });

    const viewButtons = screen.getAllByRole('button', { name: /View/i });
    fireEvent.click(viewButtons[0]);

    await waitFor(() => {
      expect(screen.getByText('Payment Transaction Details')).toBeInTheDocument();
    });
  });

  it('renders checkout buttons when paid plans are available to upgrade', async () => {
    vi.mocked(billingApi.getBillingHistory).mockResolvedValue([]);
    vi.mocked(billingApi.getAvailablePlans).mockResolvedValue([
      {
        id: 'plan-pro-id',
        name: 'Growth Pro',
        code: 'growth_pro',
        price_monthly: '1500.00',
        price_yearly: '15000.00',
        currency: 'ETB',
        description: 'Complete suite',
        trial_days: 14,
        max_agents: 10,
        max_teams: 5,
        features_list: ['live_chat'],
      },
    ]);

    render(<BillingHistoryCard organizationId="org-123" />, {
      wrapper: createTestWrapper(),
    });

    await waitFor(() => {
      expect(screen.getByText('Pay with Chapa')).toBeInTheDocument();
      expect(screen.getByText('Bank Transfer / Telebirr')).toBeInTheDocument();
    });
  });
});
