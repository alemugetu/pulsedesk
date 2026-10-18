/**
 * Platform Organization Service.
 * Phase 01B - Platform Organization Control & Management.
 */

import { api } from '../../../api/client';
import type {
  PlatformOrganizationDetail,
  PlatformOrganizationFilterParams,
  PlatformOrganizationListResponse,
  PlatformOrganizationMetrics,
} from '../types/platform';

const BASE_URL = '/api/v1/platform/organizations';

/**
 * Fetch cross-tenant organization list with search, filter, and pagination.
 */
export async function getPlatformOrganizations(
  params?: PlatformOrganizationFilterParams
): Promise<PlatformOrganizationListResponse> {
  const queryParams = new URLSearchParams();
  if (params?.search) queryParams.set('search', params.search);
  if (params?.status) queryParams.set('status', params.status);
  if (params?.ordering) queryParams.set('ordering', params.ordering);
  if (params?.page) queryParams.set('page', String(params.page));
  if (params?.page_size) queryParams.set('page_size', String(params.page_size));

  const query = queryParams.toString();
  const url = query ? `${BASE_URL}/?${query}` : `${BASE_URL}/`;
  return api.get<PlatformOrganizationListResponse>(url);
}

/**
 * Fetch platform-wide organization aggregate metrics.
 */
export async function getPlatformOrganizationMetrics(): Promise<PlatformOrganizationMetrics> {
  return api.get<PlatformOrganizationMetrics>(`${BASE_URL}/metrics/`);
}

/**
 * Fetch complete detail for a specific organization.
 */
export async function getPlatformOrganizationDetail(
  id: string
): Promise<PlatformOrganizationDetail> {
  return api.get<PlatformOrganizationDetail>(`${BASE_URL}/${id}/`);
}

/**
 * Suspend an active organization.
 */
export async function suspendPlatformOrganization(
  id: string,
  reason: string = ''
): Promise<PlatformOrganizationDetail> {
  return api.post<PlatformOrganizationDetail>(`${BASE_URL}/${id}/suspend/`, {
    reason,
  });
}

/**
 * Reactivate a suspended organization.
 */
export async function reactivatePlatformOrganization(
  id: string,
  reason: string = ''
): Promise<PlatformOrganizationDetail> {
  return api.post<PlatformOrganizationDetail>(`${BASE_URL}/${id}/reactivate/`, {
    reason,
  });
}

/**
 * Archive an organization.
 */
export async function archivePlatformOrganization(
  id: string,
  reason: string = ''
): Promise<PlatformOrganizationDetail> {
  return api.post<PlatformOrganizationDetail>(`${BASE_URL}/${id}/archive/`, {
    reason,
  });
}

/**
 * Unarchive / restore an archived organization back to active.
 */
export async function unarchivePlatformOrganization(
  id: string,
  reason: string = ''
): Promise<PlatformOrganizationDetail> {
  return api.post<PlatformOrganizationDetail>(`${BASE_URL}/${id}/unarchive/`, {
    reason,
  });
}

