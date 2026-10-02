/**
 * Platform Administrator Service.
 * Phase 01C - Platform Administrator Management.
 */

import { api } from '../../../api/client';
import type {
  CreatePlatformAdminRequest,
  PlatformAdministrator,
  PlatformAdministratorFilterParams,
  PlatformAdministratorListResponse,
  PlatformAdminMetrics,
  UpdatePlatformAdminRequest,
} from '../types/platform';

const BASE_URL = '/api/v1/platform/administrators';

/**
 * Fetch platform administrator list with search, role filter, active filter, and pagination.
 */
export async function getPlatformAdministrators(
  params?: PlatformAdministratorFilterParams
): Promise<PlatformAdministratorListResponse> {
  const queryParams = new URLSearchParams();
  if (params?.search) queryParams.set('search', params.search);
  if (params?.role) queryParams.set('role', params.role);
  if (params?.is_active !== undefined) queryParams.set('is_active', String(params.is_active));
  if (params?.ordering) queryParams.set('ordering', params.ordering);
  if (params?.page) queryParams.set('page', String(params.page));
  if (params?.page_size) queryParams.set('page_size', String(params.page_size));

  const query = queryParams.toString();
  const url = query ? `${BASE_URL}/?${query}` : `${BASE_URL}/`;
  return api.get<PlatformAdministratorListResponse>(url);
}

/**
 * Fetch platform administrator aggregate metrics (total, superusers, staff, active).
 */
export async function getPlatformAdminMetrics(): Promise<PlatformAdminMetrics> {
  return api.get<PlatformAdminMetrics>(`${BASE_URL}/metrics/`);
}

/**
 * Fetch single platform administrator by ID.
 */
export async function getPlatformAdministratorDetail(
  id: string
): Promise<PlatformAdministrator> {
  return api.get<PlatformAdministrator>(`${BASE_URL}/${id}/`);
}

/**
 * Provision a new platform administrator or promote an existing user.
 */
export async function createPlatformAdministrator(
  data: CreatePlatformAdminRequest
): Promise<PlatformAdministrator> {
  return api.post<PlatformAdministrator>(`${BASE_URL}/`, data);
}

/**
 * Update an administrator's role (is_superuser, is_staff) or active status.
 */
export async function updatePlatformAdministrator(
  id: string,
  data: UpdatePlatformAdminRequest
): Promise<PlatformAdministrator> {
  return api.patch<PlatformAdministrator>(`${BASE_URL}/${id}/`, data);
}

/**
 * Deactivate a platform administrator.
 */
export async function deactivatePlatformAdministrator(
  id: string,
  reason?: string
): Promise<PlatformAdministrator> {
  return api.delete<PlatformAdministrator>(`${BASE_URL}/${id}/`, {
    data: reason ? { reason } : undefined,
  });
}
