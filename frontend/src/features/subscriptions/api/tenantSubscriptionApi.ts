/**
 * Tenant Subscription API Client.
 * Startup Capability 03 — Phase 03C: Tenant Entitlement Enforcement.
 */

import { api } from '../../../api/client';
import type { TenantEntitlements } from '../types/tenantSubscription';

/**
 * Fetch tenant subscription status, active plan, seat quotas, and feature flags.
 * GET /api/v1/organizations/<organization_id>/subscription/
 */
export async function getTenantSubscription(
  organizationId: string
): Promise<TenantEntitlements> {
  return api.get<TenantEntitlements>(
    `/api/v1/organizations/${organizationId}/subscription/`
  );
}
