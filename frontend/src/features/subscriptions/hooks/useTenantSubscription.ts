/**
 * Hook to access tenant subscription entitlements, seat limits, and feature flags.
 * Startup Capability 03 — Phase 03C: Tenant Entitlement Enforcement.
 */

import { useQuery } from '@tanstack/react-query';
import * as orgContextModule from '../../organizations/context/organizationContextDef';
import { getTenantSubscription } from '../api/tenantSubscriptionApi';
import type { TenantEntitlements } from '../types/tenantSubscription';

export const tenantSubscriptionKeys = {
  all: ['tenant-subscription'] as const,
  detail: (orgId: string) => [...tenantSubscriptionKeys.all, orgId] as const,
};

export function useTenantSubscription(explicitOrgId?: string) {
  let contextOrgId: string | undefined;
  if (!explicitOrgId) {
    if (typeof orgContextModule.useOptionalOrganizationContext === 'function') {
      contextOrgId = orgContextModule.useOptionalOrganizationContext()?.currentOrganization?.id;
    } else if (typeof orgContextModule.useOrganizationContext === 'function') {
      try {
        contextOrgId = orgContextModule.useOrganizationContext()?.currentOrganization?.id;
      } catch {
        contextOrgId = undefined;
      }
    }
  }

  const orgId = explicitOrgId || contextOrgId;

  const query = useQuery<TenantEntitlements>({
    queryKey: orgId ? tenantSubscriptionKeys.detail(orgId) : ['tenant-subscription', 'none'],
    queryFn: () => {
      if (!orgId) throw new Error('No organization ID provided');
      return getTenantSubscription(orgId);
    },
    enabled: Boolean(orgId),
    staleTime: 60 * 1000,
  });

  const entitlements = query.data;

  const hasFeature = (featureKey: string): boolean => {
    if (!entitlements) return false;
    return Boolean(entitlements.features[featureKey]);
  };

  const isSeatLimitReached = Boolean(entitlements?.seats?.is_limit_reached);
  const remainingSeats = entitlements?.seats?.remaining ?? null;
  const currentSeats = entitlements?.seats?.current ?? 0;
  const maxSeats = entitlements?.seats?.limit ?? 0;
  const isUnlimitedSeats = Boolean(entitlements?.seats?.is_unlimited);

  const planName = entitlements?.plan?.name || (entitlements ? 'Starter (Default)' : 'Loading...');
  const planCode = entitlements?.plan?.code || '';
  const isTrialActive = Boolean(entitlements?.subscription?.is_trial_active);
  const daysRemainingInTrial = entitlements?.subscription?.days_remaining_in_trial ?? null;
  const subscriptionStatus = entitlements?.subscription?.status || null;

  return {
    ...query,
    entitlements,
    hasFeature,
    isSeatLimitReached,
    remainingSeats,
    currentSeats,
    maxSeats,
    isUnlimitedSeats,
    planName,
    planCode,
    isTrialActive,
    daysRemainingInTrial,
    subscriptionStatus,
  };
}
