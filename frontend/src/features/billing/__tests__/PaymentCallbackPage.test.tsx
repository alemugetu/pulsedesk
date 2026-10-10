/**
 * Unit tests for Startup Capability 04 — Phase 04B: Chapa Payment Verification Callback Page.
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as billingApi from '../api/billingApi';
import { PaymentCallbackPage } from '../../../pages/app/PaymentCallbackPage';
import type { PaymentTransactionDetail } from '../types/billing.types';

vi.mock('../api/billingApi');

const mockSuccessTx: PaymentTransactionDetail = {
  id: 'tx-uuid-success',
  tx_ref: 'PD-TX-202610-SUCCESS',
  organization: 'org-test-123',
  plan_name: 'Enterprise Plan',
  plan_code: 'enterprise',
  billing_cycle: 'YEARLY',
  payment_type: 'SUBSCRIPTION_NEW',
  payment_method_type: 'CHAPA',
  payment_method_name: 'Chapa Online Gateway',
  amount: '35000.00',
  currency: 'ETB',
  status: 'SUCCESSFUL',
  status_display: 'Successful',
  paid_at: '2026-10-10T14:30:00Z',
  created_at: '2026-10-10T14:25:00Z',
  invoice_number: 'INV-202610-9999',
  gateway_reference: 'chapa-gw-ref-123',
  failure_reason: '',
  notes: 'Online Chapa checkout',
  initiated_by_name: 'Finance User',
  verified_by_name: null,
  verified_at: '2026-10-10T14:30:00Z',
  metadata: {},
};

function renderCallbackPage(initialUrl: string) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialUrl]}>
        <Routes>
          <Route path="/billing/payment-callback" element={<PaymentCallbackPage />} />
          <Route path="/app/settings" element={<div>Settings Page Mock</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('PaymentCallbackPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders invalid return link when tx_ref parameter is missing', () => {
    renderCallbackPage('/billing/payment-callback');

    expect(screen.getByText('Invalid Return Link')).toBeInTheDocument();
    expect(
      screen.getByText('No transaction reference was provided in the URL parameters.')
    ).toBeInTheDocument();
  });

  it('triggers server-side verification and displays success screen on SUCCESSFUL status', async () => {
    vi.mocked(billingApi.verifyChapaPayment).mockResolvedValue(mockSuccessTx);

    renderCallbackPage('/billing/payment-callback?tx_ref=PD-TX-202610-SUCCESS&org_id=org-test-123');

    // Should call API
    await waitFor(() => {
      expect(billingApi.verifyChapaPayment).toHaveBeenCalledWith(
        'org-test-123',
        'PD-TX-202610-SUCCESS'
      );
    });

    // Should show success state
    await waitFor(() => {
      expect(screen.getByText('Subscription Activated!')).toBeInTheDocument();
      expect(screen.getByText('Payment Confirmed')).toBeInTheDocument();
      expect(screen.getByText('PD-TX-202610-SUCCESS')).toBeInTheDocument();
      expect(screen.getByText('35,000 ETB')).toBeInTheDocument();
      expect(screen.getByText('INV-202610-9999')).toBeInTheDocument();
      expect(screen.getByText(/Enterprise Plan/i)).toBeInTheDocument();
    });
  });

  it('displays payment verification failed message when backend rejects payment', async () => {
    vi.mocked(billingApi.verifyChapaPayment).mockRejectedValue({
      detail: 'Chapa reported transaction as failed: Insufficient funds.',
    });

    renderCallbackPage('/billing/payment-callback?tx_ref=PD-TX-202610-FAIL&org_id=org-test-123');

    await waitFor(() => {
      expect(screen.getByText('Could Not Verify Payment')).toBeInTheDocument();
      expect(
        screen.getByText('Chapa reported transaction as failed: Insufficient funds.')
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Retry Verification/i })).toBeInTheDocument();
    });
  });

  it('retries verification when clicking Retry Verification button', async () => {
    vi.mocked(billingApi.verifyChapaPayment)
      .mockRejectedValueOnce({ detail: 'Temporary network timeout' })
      .mockResolvedValueOnce(mockSuccessTx);

    renderCallbackPage('/billing/payment-callback?tx_ref=PD-TX-202610-SUCCESS&org_id=org-test-123');

    await waitFor(() => {
      expect(screen.getByText('Temporary network timeout')).toBeInTheDocument();
    });

    const retryBtn = screen.getByRole('button', { name: /Retry Verification/i });
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(screen.getByText('Subscription Activated!')).toBeInTheDocument();
    });
  });
});
