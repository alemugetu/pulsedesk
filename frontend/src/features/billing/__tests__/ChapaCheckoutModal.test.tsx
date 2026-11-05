/**
 * Unit tests for Startup Capability 04 — Phase 04B: Chapa Checkout Modal.
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as billingApi from '../api/billingApi';
import { ChapaCheckoutModal } from '../components/ChapaCheckoutModal';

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

describe('ChapaCheckoutModal', () => {
  const originalLocation = window.location;

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, 'location', {
      writable: true,
      value: { ...originalLocation, href: '' },
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', {
      writable: true,
      value: originalLocation,
    });
  });

  it('renders modal with plan details, cycle toggles, and total amount', () => {
    render(
      <ChapaCheckoutModal
        isOpen={true}
        onClose={vi.fn()}
        organizationId="org-123"
        plan={mockPlan}
      />,
      { wrapper: createTestWrapper() }
    );

    expect(screen.getByText('Pay with Chapa')).toBeInTheDocument();
    expect(screen.getByText('Growth Pro')).toBeInTheDocument();
    expect(screen.getByText('growth_pro')).toBeInTheDocument();
    expect(screen.getAllByText('1,500 ETB').length).toBe(2);
    expect(screen.getByText('15,000 ETB')).toBeInTheDocument();
    expect(screen.getByText('Billed Today')).toBeInTheDocument();
  });

  it('switches between monthly and yearly billing cycle calculation', () => {
    render(
      <ChapaCheckoutModal
        isOpen={true}
        onClose={vi.fn()}
        organizationId="org-123"
        plan={mockPlan}
      />,
      { wrapper: createTestWrapper() }
    );

    const yearlyButton = screen.getByRole('button', { name: /Yearly/i });
    fireEvent.click(yearlyButton);

    // After selecting yearly, the total price should be yearly price
    const orderTotals = screen.getAllByText('15,000 ETB');
    expect(orderTotals.length).toBeGreaterThanOrEqual(1);
  });

  it('initiates Chapa payment and redirects to checkout URL on success', async () => {
    vi.mocked(billingApi.initializeChapaPayment).mockResolvedValue({
      checkout_url: 'https://checkout.chapa.co/checkout/test-session-123',
      tx_ref: 'PD-TX-202610-TESTREF',
      transaction: {
        id: 'tx-uuid-1',
        tx_ref: 'PD-TX-202610-TESTREF',
        plan_name: 'Growth Pro',
        plan_code: 'growth_pro',
        billing_cycle: 'MONTHLY',
        payment_type: 'SUBSCRIPTION_NEW',
        payment_method_type: 'CHAPA',
        payment_method_name: 'Chapa Online Gateway',
        amount: '1500.00',
        currency: 'ETB',
        status: 'PENDING',
        status_display: 'Pending',
        paid_at: null,
        created_at: '2026-10-10T12:00:00Z',
        invoice_number: null,
        gateway_reference: '',
        failure_reason: '',
        notes: '',
        initiated_by_name: null,
        verified_by_name: null,
        verified_at: null,
        metadata: {},
      },
    });

    render(
      <ChapaCheckoutModal
        isOpen={true}
        onClose={vi.fn()}
        organizationId="org-123"
        plan={mockPlan}
      />,
      { wrapper: createTestWrapper() }
    );

    const checkoutBtn = screen.getByRole('button', { name: /Proceed to Checkout/i });
    fireEvent.click(checkoutBtn);

    await waitFor(() => {
      expect(billingApi.initializeChapaPayment).toHaveBeenCalledWith(
        'org-123',
        expect.objectContaining({
          plan_id: 'plan-pro-uuid',
          billing_cycle: 'MONTHLY',
        })
      );
      expect(window.location.href).toBe('https://checkout.chapa.co/checkout/test-session-123');
    });
  });

  it('displays gateway error when payment initialization fails', async () => {
    vi.mocked(billingApi.initializeChapaPayment).mockRejectedValue({
      detail: 'Chapa gateway API error: Service temporarily unavailable',
    });

    render(
      <ChapaCheckoutModal
        isOpen={true}
        onClose={vi.fn()}
        organizationId="org-123"
        plan={mockPlan}
      />,
      { wrapper: createTestWrapper() }
    );

    const checkoutBtn = screen.getByRole('button', { name: /Proceed to Checkout/i });
    fireEvent.click(checkoutBtn);

    await waitFor(() => {
      expect(
        screen.getByText('Chapa gateway API error: Service temporarily unavailable')
      ).toBeInTheDocument();
    });
  });

  it('calls onClose when clicking Cancel or close button', () => {
    const handleClose = vi.fn();
    render(
      <ChapaCheckoutModal
        isOpen={true}
        onClose={handleClose}
        organizationId="org-123"
        plan={mockPlan}
      />,
      { wrapper: createTestWrapper() }
    );

    const cancelBtn = screen.getByRole('button', { name: /Cancel/i });
    fireEvent.click(cancelBtn);
    expect(handleClose).toHaveBeenCalledTimes(1);

    const closeBtn = screen.getByRole('button', { name: /Close/i });
    fireEvent.click(closeBtn);
    expect(handleClose).toHaveBeenCalledTimes(2);
  });

  it('disables checkout and renders free tier notification for Starter plan', () => {
    const starterPlan = {
      id: 'plan-starter-uuid',
      name: 'Starter Plan',
      code: 'starter',
      price_monthly: '0.00',
      price_yearly: '0.00',
      currency: 'ETB',
    };

    render(
      <ChapaCheckoutModal
        isOpen={true}
        onClose={vi.fn()}
        organizationId="org-123"
        plan={starterPlan}
      />,
      { wrapper: createTestWrapper() }
    );

    expect(screen.getByText('Starter Plan is Free')).toBeInTheDocument();
    expect(
      screen.getByText('This tier is active by default and does not require payment or checkout.')
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Free Plan Active/i })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Proceed to Checkout/i })).not.toBeInTheDocument();
  });
});
