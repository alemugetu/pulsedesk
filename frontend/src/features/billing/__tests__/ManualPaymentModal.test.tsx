/**
 * Unit tests for Startup Capability 04 — Phase 04C: Manual Payment Modal.
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as billingApi from '../api/billingApi';
import { ManualPaymentModal } from '../components/ManualPaymentModal';
import type { PaymentMethodConfig, PaymentTransactionDetail } from '../types/billing.types';

vi.mock('../api/billingApi');

const mockPlan = {
  id: 'plan-pro-uuid',
  name: 'Growth Pro',
  code: 'growth_pro',
  price_monthly: '1500.00',
  price_yearly: '15000.00',
  currency: 'ETB',
  description: 'Full feature set for growing teams.',
};

const mockMethods: PaymentMethodConfig[] = [
  {
    id: 'method-cbe',
    code: 'cbe',
    name: 'Commercial Bank of Ethiopia (CBE)',
    method_type: 'BANK_TRANSFER',
    method_type_display: 'Bank Transfer',
    account_name: 'PulseDesk Technologies PLC',
    account_number: '1000123456789',
    instructions: 'Transfer to CBE account 1000123456789 and note your company name.',
    is_active: true,
    display_order: 1,
    metadata: {},
  },
  {
    id: 'method-telebirr',
    code: 'telebirr',
    name: 'Telebirr SuperApp',
    method_type: 'TELEBIRR',
    method_type_display: 'Telebirr',
    account_name: 'PulseDesk Technologies',
    account_number: '987654',
    instructions: 'Pay via Telebirr merchant code 987654.',
    is_active: true,
    display_order: 2,
    metadata: {},
  },
  {
    id: 'method-chapa',
    code: 'chapa',
    name: 'Chapa Gateway',
    method_type: 'CHAPA',
    method_type_display: 'Card / Chapa',
    account_name: '',
    account_number: '',
    instructions: '',
    is_active: true,
    display_order: 3,
    metadata: {},
  },
];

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

describe('ManualPaymentModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(billingApi.getPaymentMethods).mockResolvedValue(mockMethods);
  });

  it('renders modal with plan details, cycle toggles, and manual payment methods', async () => {
    render(
      <ManualPaymentModal
        isOpen={true}
        onClose={vi.fn()}
        organizationId="org-123"
        plan={mockPlan}
      />,
      { wrapper: createTestWrapper() }
    );

    // Verify Title & Plan
    expect(screen.getByText('Manual Bank Transfer / Telebirr')).toBeInTheDocument();
    expect(screen.getByText('Growth Pro')).toBeInTheDocument();

    // Verify monthly and yearly cycle toggles
    expect(screen.getAllByText('1,500 ETB').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('15,000 ETB')).toBeInTheDocument();

    // Verify dropdown has manual methods (CBE and Telebirr), but not Chapa
    await waitFor(() => {
      expect(screen.getByRole('combobox')).toBeInTheDocument();
    });
    expect(screen.getByRole('option', { name: /Commercial Bank of Ethiopia/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Telebirr SuperApp/i })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Chapa/i })).not.toBeInTheDocument();

    // Before selection, prompt is shown
    expect(
      screen.getByText('Please select a bank or mobile wallet above')
    ).toBeInTheDocument();

    // Select CBE from dropdown
    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: 'method-cbe' } });

    // Verify Bank account details card is now displayed
    expect(screen.getByText('1000123456789')).toBeInTheDocument();
    expect(screen.getByText('PulseDesk Technologies PLC')).toBeInTheDocument();
  });

  it('switches between monthly and yearly billing cycles', async () => {
    render(
      <ManualPaymentModal
        isOpen={true}
        onClose={vi.fn()}
        organizationId="org-123"
        plan={mockPlan}
      />,
      { wrapper: createTestWrapper() }
    );

    // Default is monthly: Total is 1,500 ETB
    expect(screen.getByText('Total Transfer Amount')).toBeInTheDocument();

    // Click Yearly toggle
    fireEvent.click(screen.getByRole('button', { name: /annual yearly 15,000 etb/i }));

    // Amount updates: both the button and the Total display 15,000 ETB
    expect(screen.getAllByText('15,000 ETB').length).toBe(2);
  });

  it('switches payment channel and displays Telebirr details', async () => {
    render(
      <ManualPaymentModal
        isOpen={true}
        onClose={vi.fn()}
        organizationId="org-123"
        plan={mockPlan}
      />,
      { wrapper: createTestWrapper() }
    );

    await waitFor(() => {
      expect(screen.getByRole('combobox')).toBeInTheDocument();
    });

    // Select Telebirr from dropdown
    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: 'method-telebirr' } });

    // Should display Telebirr account number and instructions
    expect(screen.getByText('987654')).toBeInTheDocument();
    expect(screen.getByText('Pay via Telebirr merchant code 987654.')).toBeInTheDocument();
  });

  it('submits manual payment and shows pending verification confirmation', async () => {
    const mockSuccessResponse: PaymentTransactionDetail = {
      id: 'tx-new-999',
      tx_ref: 'PD-TX-202610-TEST999',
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
      bank_reference: 'FT261019ABCD',
      receipt_url: '/api/v1/organizations/org-123/billing/transactions/tx-new-999/receipt/',
      receipt_original_name: 'cbe_slip.pdf',
      paid_at: null,
      created_at: '2026-10-10T14:00:00Z',
      invoice_number: null,
      gateway_reference: '',
      failure_reason: '',
      notes: 'Paid at CBE branch',
      initiated_by_name: 'Alex Kebede',
      verified_by_name: null,
      verified_at: null,
      metadata: {},
    };

    vi.mocked(billingApi.initiateManualPayment).mockResolvedValue(mockSuccessResponse);

    render(
      <ManualPaymentModal
        isOpen={true}
        onClose={vi.fn()}
        organizationId="org-123"
        plan={mockPlan}
      />,
      { wrapper: createTestWrapper() }
    );

    await waitFor(() => {
      expect(screen.getByRole('combobox')).toBeInTheDocument();
    });

    // Select CBE from dropdown
    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: 'method-cbe' } });

    // Fill in bank reference
    const bankRefInput = screen.getByPlaceholderText('e.g. FT261019ABCD or TB-987654321');
    fireEvent.change(bankRefInput, { target: { value: 'FT261019ABCD' } });

    // Submit the form
    const submitBtn = screen.getByRole('button', { name: /submit manual payment/i });
    fireEvent.click(submitBtn);

    // Verify submission called
    await waitFor(() => {
      expect(billingApi.initiateManualPayment).toHaveBeenCalledWith(
        'org-123',
        expect.objectContaining({
          plan_id: 'plan-pro-uuid',
          billing_cycle: 'MONTHLY',
          payment_method_config_id: 'method-cbe',
          bank_reference: 'FT261019ABCD',
        })
      );
    });

    // Verify Post-submission Confirmation view
    await waitFor(() => {
      expect(screen.getByText('Payment Record Created')).toBeInTheDocument();
      expect(screen.getByText('PD-TX-202610-TEST999')).toBeInTheDocument();
      expect(screen.getByText('Verification Pending')).toBeInTheDocument();
      expect(screen.getByText(/cbe_slip\.pdf/)).toBeInTheDocument();
    });
  });

  it('rejects invalid file type for receipt slip', async () => {
    render(
      <ManualPaymentModal
        isOpen={true}
        onClose={vi.fn()}
        organizationId="org-123"
        plan={mockPlan}
      />,
      { wrapper: createTestWrapper() }
    );

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).not.toBeNull();

    // Upload an invalid text file
    const invalidFile = new File(['hello'], 'invalid.txt', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [invalidFile] } });

    // Verify validation error
    expect(
      screen.getByText('Invalid file type. Please upload a PDF, PNG, JPG, or WEBP slip.')
    ).toBeInTheDocument();
  });
});
