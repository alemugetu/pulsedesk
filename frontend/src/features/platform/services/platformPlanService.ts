/**
 * Platform Subscription & Plan Tier Management API Service.
 * Startup Capability 03 — Phase 03B.
 */

import { api } from '../../../api/client';
import type {
  AssignPlanPayload,
  OrganizationSubscription,
  Plan,
  PlanCreatePayload,
  PlanStatus,
  PlanUpdatePayload,
} from '../types/subscriptions';

const PLANS_BASE_URL = '/api/v1/platform/plans';
const ORGS_BASE_URL = '/api/v1/platform/organizations';

/**
 * Fetch platform commercial plans catalog with optional filters.
 */
export async function getPlatformPlans(params?: {
  status?: string;
  search?: string;
  include_archived?: boolean;
}): Promise<Plan[]> {
  const queryParams = new URLSearchParams();
  if (params?.status) queryParams.set('status', params.status);
  if (params?.search) queryParams.set('search', params.search);
  if (params?.include_archived) queryParams.set('include_archived', 'true');

  const query = queryParams.toString();
  const url = query ? `${PLANS_BASE_URL}/?${query}` : `${PLANS_BASE_URL}/`;
  return api.get<Plan[]>(url);
}

/**
 * Fetch single plan tier details including active subscriber count.
 */
export async function getPlatformPlanDetail(id: string): Promise<Plan> {
  return api.get<Plan>(`${PLANS_BASE_URL}/${id}/`);
}

/**
 * Create a new commercial plan tier.
 */
export async function createPlatformPlan(payload: PlanCreatePayload): Promise<Plan> {
  return api.post<Plan>(`${PLANS_BASE_URL}/`, payload);
}

/**
 * Update an existing plan tier.
 */
export async function updatePlatformPlan(
  id: string,
  payload: PlanUpdatePayload
): Promise<Plan> {
  return api.patch<Plan>(`${PLANS_BASE_URL}/${id}/`, payload);
}

/**
 * Transition plan operational lifecycle status (ACTIVE, INACTIVE, ARCHIVED).
 */
export async function transitionPlatformPlanStatus(
  id: string,
  status: PlanStatus
): Promise<Plan> {
  return api.post<Plan>(`${PLANS_BASE_URL}/${id}/status/`, { status });
}

/**
 * Fetch active subscription and seat capacity metrics for an organization.
 */
export async function getPlatformOrganizationSubscription(
  organizationId: string
): Promise<OrganizationSubscription> {
  return api.get<OrganizationSubscription>(
    `${ORGS_BASE_URL}/${organizationId}/subscription/`
  );
}

/**
 * Assign or change an organization's subscription plan tier.
 */
export async function assignPlatformOrganizationPlan(
  organizationId: string,
  payload: AssignPlanPayload
): Promise<OrganizationSubscription> {
  return api.post<OrganizationSubscription>(
    `${ORGS_BASE_URL}/${organizationId}/subscription/`,
    payload
  );
}
