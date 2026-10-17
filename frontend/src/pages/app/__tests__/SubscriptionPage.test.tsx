/**
 * Unit tests for SubscriptionPage and Plan Upgrade flow.
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as billingApi from '../../../features/billing/api/billingApi';
import * as orgContextModule from '../../../features/organizations/context/organizationContextDef';
import * as tenantApi from '../../../features/subscriptions/api/tenantSubscriptionApi';
import type { Organization } from '../../../features/organizations/types/organization';
import type { TenantEntitlements, TenantPlanInfo } from '../../../features/subscriptions/types/tenantSubscription';
import { SubscriptionPage } from '../SubscriptionPage';

vi.mock('../../../features/subscriptions/api/tenantSubscriptionApi');
vi.mock('../../../features/billing/api/billingApi');
vi.mock('../../../features/organizations/context/organizationContextDef');

const mockOrganization: Organization = {
  id: 'org-test-uuid',
  name: 'Acme Ethiopia Corp',
  slug: 'acme-ethiopia',
  status: 'ACTIVE',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const mockEntitlements: TenantEntitlements = {
  organization_id: 'org-test-uuid',
  organization_name: 'Acme Ethiopia Corp',
  is_active: true,
  subscription: {
    id: 'sub-active-1',
    status: 'ACTIVE',
    is_active: true,
    is_trial_active: false,
    days_remaining_in_trial: null,
    billing_cycle: 'YEARLY',
    trial_start: null,
    trial_end: null,
    current_period_start: '2026-10-01T00:00:00Z',
    current_period_end: '2027-10-01T00:00:00Z',
    cancel_at_period_end: false,
    canceled_at: null,
  },
  plan: {
    id: 'plan-starter',
    code: 'starter',
    name: 'Starter Plan',
    description: 'For small teams getting started with incident response.',
    price_monthly: '0.00',
    price_yearly: '0.00',
    currency: 'ETB',
    trial_days: 14,
    max_agents: 3,
    max_teams: 1,
    features_list: ['Up to 3 Agent Seats', '1 Support Team', 'Core Incidents'],
  },
  seats: {
    current: 2,
    limit: 3,
    remaining: 1,
    is_unlimited: false,
    is_limit_reached: false,
  },
  teams: {
    limit: 1,
    is_unlimited: false,
  },
  features: {
    custom_sla: false,
    export_reports: false,
    api_access: false,
    priority_support: false,
  },
  evaluated_at: '2026-10-17T12:00:00Z',
};

const mockPlans: TenantPlanInfo[] = [
  {
    id: 'plan-starter-id',
    code: 'starter',
    name: 'Starter Plan',
    description: 'For small teams getting started with incident management.',
    price_monthly: '0.00',
    price_yearly: '0.00',
    currency: 'ETB',
    trial_days: 14,
    max_agents: 3,
    max_teams: 1,
    features_list: ['3 Agent Seats', '1 Team'],
  },
  {
    id: 'plan-pro-id',
    code: 'professional',
    name: 'Professional Plan',
    description: 'For growing teams requiring custom SLAs and reports.',
    price_monthly: '1500.00',
    price_yearly: '15000.00',
    currency: 'ETB',
    trial_days: 14,
    max_agents: 15,
    max_teams: 5,
    features_list: ['15 Agent Seats', 'Custom SLAs', 'Report Exports'],
  },
  {
    id: 'plan-enterprise-id',
    code: 'enterprise',
    name: 'Enterprise Plan',
    description: 'For mission-critical operations with dedicated support.',
    price_monthly: '5000.00',
    price_yearly: '50000.00',
    currency: 'ETB',
    trial_days: 0,
    max_agents: 0,
    max_teams: 0,
    features_list: ['Unlimited Seats', 'Dedicated Account Manager'],
  },
];

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

describe('SubscriptionPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(orgContextModule.useOrganizationContext).mockReturnValue({
      currentOrganization: mockOrganization,
      organizations: [mockOrganization],
      isLoadingOrganizations: false,
      isLoadingCurrent: false,
      organizationsError: null,
      currentError: null,
      hasOrganizations: true,
      selectOrganization: vi.fn(),
      clearCurrentOrganization: vi.fn(),
      createOrganization: vi.fn(),
      refreshOrganizations: vi.fn().mockResolvedValue(undefined),
      hasPermission: () => true,
      getCurrentRole: () => 'OWNER',
    });

    vi.mocked(tenantApi.getTenantSubscription).mockResolvedValue(mockEntitlements);
    vi.mocked(billingApi.getAvailablePlans).mockResolvedValue(mockPlans);
    vi.mocked(billingApi.getBillingHistory).mockResolvedValue([]);
    vi.mocked(billingApi.getPaymentMethods).mockResolvedValue([]);
  });

  it('renders page header, billing cycle toggle, and current subscription plan', async () => {
    render(<SubscriptionPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText('Subscription & Plans')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /feature.*comparison/i })).toBeInTheDocument();
    });

    // Check plan cards are rendered
    expect(screen.getAllByText('Starter').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Professional').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Enterprise').length).toBeGreaterThanOrEqual(1);

    // Current subscription badge on Starter
    expect(screen.getAllByText('CURRENT SUBSCRIPTION').length).toBeGreaterThanOrEqual(1);

    // Recommended badge on Professional
    expect(screen.getAllByText('RECOMMENDED').length).toBeGreaterThanOrEqual(1);
  });

  it('toggles billing cycle between Annually and Monthly and updates prices', async () => {
    render(<SubscriptionPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText('Subscription & Plans')).toBeInTheDocument();
    });

    // Default is Annually with yearly prices
    expect(screen.getAllByText(/15,000 ETB/).length).toBeGreaterThanOrEqual(1);

    // Switch to Monthly
    const monthlyBtn = screen.getByRole('button', { name: /^monthly$/i });
    fireEvent.click(monthlyBtn);

    // Shows monthly prices
    await waitFor(() => {
      expect(screen.getAllByText(/1,500 ETB/).length).toBeGreaterThanOrEqual(1);
    });

    // Switch back to Annually
    const annuallyBtn = screen.getByRole('button', { name: /annually/i });
    fireEvent.click(annuallyBtn);

    await waitFor(() => {
      expect(screen.getAllByText(/15,000 ETB/).length).toBeGreaterThanOrEqual(1);
    });
  });

  it('opens PaymentMethodChoiceModal when clicking Upgrade on Professional plan', async () => {
    render(<SubscriptionPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText('Subscription & Plans')).toBeInTheDocument();
    });

    // Find and click Upgrade on Professional plan
    const upgradeBtns = screen.getAllByRole('button', { name: /upgrade/i });
    fireEvent.click(upgradeBtns[0]);

    // Verify PaymentMethodChoiceModal is open
    await waitFor(() => {
      expect(screen.getByText('Select Payment Method')).toBeInTheDocument();
      expect(screen.getByText(/Pay Online with Chapa/i)).toBeInTheDocument();
      expect(screen.getByText(/Direct Ethiopian Bank Transfer & Telebirr/i)).toBeInTheDocument();
    });

    // Clicking "Proceed to Chapa Checkout" opens ChapaCheckoutModal
    const chapaBtn = screen.getByRole('button', { name: /proceed to chapa checkout/i });
    fireEvent.click(chapaBtn);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Pay with Chapa' })).toBeInTheDocument();
    });
  });

  it('allows selecting manual bank transfer from PaymentMethodChoiceModal', async () => {
    render(<SubscriptionPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText('Subscription & Plans')).toBeInTheDocument();
    });

    // Click Upgrade
    const upgradeBtns = screen.getAllByRole('button', { name: /upgrade/i });
    fireEvent.click(upgradeBtns[0]);

    await waitFor(() => {
      expect(screen.getByText('Select Payment Method')).toBeInTheDocument();
    });

    // Click "Bank Transfer & Upload Receipt"
    const manualBtn = screen.getByRole('button', { name: /bank transfer & upload receipt/i });
    fireEvent.click(manualBtn);

    // Verify ManualPaymentModal is rendered
    await waitFor(() => {
      expect(screen.getByText('Manual Bank Transfer / Telebirr')).toBeInTheDocument();
    });
  });

  it('renders Active Subscription quota usage and billing history', async () => {
    render(<SubscriptionPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText('Active Subscription & Quota Usage')).toBeInTheDocument();
      expect(screen.getByText('2 / 3')).toBeInTheDocument();
      expect(screen.getByText('Billing & Transaction History')).toBeInTheDocument();
    });
  });
});
