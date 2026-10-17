/**
 * Unit tests for Startup Capability 04 — Phase 04E: Available Plans API & Hook.
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../../api/client';
import { getAvailablePlans } from '../api/billingApi';
import { useAvailablePlans } from '../hooks/useBilling';

import type { TenantPlanInfo } from '../../subscriptions/types/tenantSubscription';

vi.mock('../../../api/client', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

const mockPlans: TenantPlanInfo[] = [
  {
    id: 'plan-starter-uuid',
    name: 'Starter Plan',
    code: 'starter',
    price_monthly: '0.00',
    price_yearly: '0.00',
    currency: 'ETB',
    description: 'Free tier for small teams',
    trial_days: 14,
    max_agents: 3,
    max_teams: 1,
    features_list: [],
  },
  {
    id: 'plan-pro-uuid',
    name: 'Growth Pro',
    code: 'growth_pro',
    price_monthly: '1500.00',
    price_yearly: '15000.00',
    currency: 'ETB',
    description: 'Advanced operations and live chat',
    trial_days: 14,
    max_agents: 10,
    max_teams: 5,
    features_list: ['live_chat', 'api_access'],
  },
];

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

describe('Available Plans (Capability 04 Phase 04E)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls GET /api/v1/organizations/:orgId/billing/plans/ via getAvailablePlans', async () => {
    vi.mocked(api.get).mockResolvedValue(mockPlans);

    const result = await getAvailablePlans('org-uuid-123');

    expect(api.get).toHaveBeenCalledWith(
      '/api/v1/organizations/org-uuid-123/billing/plans/'
    );
    expect(result).toHaveLength(2);
    expect(result[1].name).toBe('Growth Pro');
    expect(result[1].price_monthly).toBe('1500.00');
  });

  it('queries available plans via useAvailablePlans hook', async () => {
    vi.mocked(api.get).mockResolvedValue(mockPlans);

    const { result } = renderHook(() => useAvailablePlans('org-uuid-123'), {
      wrapper: createTestWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(result.current.data).toEqual(mockPlans);
    expect(api.get).toHaveBeenCalledWith(
      '/api/v1/organizations/org-uuid-123/billing/plans/'
    );
  });

  it('does not execute query when organizationId is undefined', () => {
    const { result } = renderHook(() => useAvailablePlans(undefined), {
      wrapper: createTestWrapper(),
    });

    expect(result.current.fetchStatus).toBe('idle');
    expect(api.get).not.toHaveBeenCalled();
  });
});
