/**
 * Unit tests for Startup Capability 03 — Phase 03C: Tenant Entitlement Enforcement.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SubscriptionEntitlementsCard } from '../../organization-settings';
import { useTenantSubscription } from '../hooks/useTenantSubscription';
import * as tenantApi from '../api/tenantSubscriptionApi';
import type { TenantEntitlements } from '../types/tenantSubscription';

// Mock the API service
vi.mock('../api/tenantSubscriptionApi');

const mockEntitlements: TenantEntitlements = {
  organization_id: 'org-test-123',
  organization_name: 'Acme Technologies',
  is_active: true,
  subscription: {
    id: 'sub-1',
    status: 'TRIALING',
    is_active: true,
    is_trial_active: true,
    days_remaining_in_trial: 12,
    billing_cycle: 'MONTHLY',
    trial_start: '2026-10-01T00:00:00Z',
    trial_end: '2026-10-15T00:00:00Z',
    current_period_start: '2026-10-01T00:00:00Z',
    current_period_end: '2026-11-01T00:00:00Z',
    cancel_at_period_end: false,
    canceled_at: null,
  },
  plan: {
    id: 'plan-pro',
    code: 'pro',
    name: 'Professional Plan',
    description: 'Advanced tooling, custom SLAs and automation.',
    price_monthly: '1500.00',
    price_yearly: '15000.00',
    currency: 'ETB',
    trial_days: 14,
    max_agents: 15,
    max_teams: 5,
    features_list: ['Custom SLAs', 'Report Exports', 'API Access'],
  },
  seats: {
    current: 4,
    limit: 15,
    remaining: 11,
    is_unlimited: false,
    is_limit_reached: false,
  },
  teams: {
    limit: 5,
    is_unlimited: false,
  },
  features: {
    custom_sla: true,
    export_reports: true,
    api_access: true,
    priority_support: false,
  },
  evaluated_at: '2026-10-06T12:00:00Z',
};

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
}

describe('Tenant Subscriptions & Entitlements', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = createTestQueryClient();
  });

  describe('tenantSubscriptionApi', () => {
    it('calls getTenantSubscription with organization id', async () => {
      vi.mocked(tenantApi.getTenantSubscription).mockResolvedValueOnce(mockEntitlements);
      const data = await tenantApi.getTenantSubscription('org-test-123');
      expect(tenantApi.getTenantSubscription).toHaveBeenCalledWith('org-test-123');
      expect(data.plan?.name).toBe('Professional Plan');
      expect(data.features.custom_sla).toBe(true);
    });
  });

  describe('SubscriptionEntitlementsCard', () => {
    it('renders plan details, quotas, and feature flags', async () => {
      vi.mocked(tenantApi.getTenantSubscription).mockResolvedValueOnce(mockEntitlements);

      render(
        <QueryClientProvider client={queryClient}>
          <SubscriptionEntitlementsCard organizationId="org-test-123" />
        </QueryClientProvider>
      );

      // Loading state check or wait for render
      expect(await screen.findByText('Plan & Subscription Entitlements')).toBeInTheDocument();
      expect(screen.getByText('Professional Plan')).toBeInTheDocument();
      expect(screen.getByText('1500.00 ETB / mo')).toBeInTheDocument();
      expect(screen.getByText('Trial (12d left)')).toBeInTheDocument();
      expect(screen.getByText('/ 15 seats')).toBeInTheDocument();
      expect(screen.getByText('11 seats available')).toBeInTheDocument();
      expect(screen.getByText('Custom SLA Policies')).toBeInTheDocument();
      expect(screen.getByText('Report Exports')).toBeInTheDocument();
      expect(screen.getByText('REST API Access')).toBeInTheDocument();
    });

    it('displays seat limit warning when capacity is full', async () => {
      const fullEntitlements: TenantEntitlements = {
        ...mockEntitlements,
        seats: {
          current: 15,
          limit: 15,
          remaining: 0,
          is_unlimited: false,
          is_limit_reached: true,
        },
      };
      vi.mocked(tenantApi.getTenantSubscription).mockResolvedValueOnce(fullEntitlements);

      render(
        <QueryClientProvider client={queryClient}>
          <SubscriptionEntitlementsCard organizationId="org-test-123" />
        </QueryClientProvider>
      );

      expect(await screen.findByText('Seat limit reached')).toBeInTheDocument();
      expect(screen.getByText('0 seats available')).toBeInTheDocument();
    });
  });

  describe('useTenantSubscription Hook', () => {
    function HookTestComponent({ orgId }: { orgId: string }) {
      const {
        hasFeature,
        isSeatLimitReached,
        remainingSeats,
        currentSeats,
        maxSeats,
        planName,
        isTrialActive,
        daysRemainingInTrial,
      } = useTenantSubscription(orgId);

      return (
        <div>
          <span data-testid="plan-name">{planName}</span>
          <span data-testid="has-custom-sla">{hasFeature('custom_sla') ? 'yes' : 'no'}</span>
          <span data-testid="has-export-reports">{hasFeature('export_reports') ? 'yes' : 'no'}</span>
          <span data-testid="is-limit-reached">{isSeatLimitReached ? 'yes' : 'no'}</span>
          <span data-testid="remaining-seats">{remainingSeats}</span>
          <span data-testid="current-seats">{currentSeats}</span>
          <span data-testid="max-seats">{maxSeats}</span>
          <span data-testid="is-trial-active">{isTrialActive ? 'yes' : 'no'}</span>
          <span data-testid="trial-days">{daysRemainingInTrial}</span>
        </div>
      );
    }

    it('provides computed entitlement helpers correctly', async () => {
      vi.mocked(tenantApi.getTenantSubscription).mockResolvedValueOnce(mockEntitlements);

      render(
        <QueryClientProvider client={queryClient}>
          <HookTestComponent orgId="org-test-123" />
        </QueryClientProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('plan-name')).toHaveTextContent('Professional Plan');
      });
      expect(screen.getByTestId('has-custom-sla')).toHaveTextContent('yes');
      expect(screen.getByTestId('has-export-reports')).toHaveTextContent('yes');
      expect(screen.getByTestId('is-limit-reached')).toHaveTextContent('no');
      expect(screen.getByTestId('remaining-seats')).toHaveTextContent('11');
      expect(screen.getByTestId('current-seats')).toHaveTextContent('4');
      expect(screen.getByTestId('max-seats')).toHaveTextContent('15');
      expect(screen.getByTestId('is-trial-active')).toHaveTextContent('yes');
      expect(screen.getByTestId('trial-days')).toHaveTextContent('12');
    });
  });
});
