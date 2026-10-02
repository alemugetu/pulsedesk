/**
 * Type definitions for Platform Administration & Organization Control.
 * Phase 01B - Platform Organization Control & Management.
 */

export type OrganizationStatus = 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';

export interface PlatformOrganizationOwner {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
}

export interface PlatformOrganizationAuditLog {
  id: string;
  action: string;
  actor_email: string;
  resource_type: string;
  changes: Record<string, unknown>;
  created_at: string;
}

export interface PlatformOrganization {
  id: string;
  name: string;
  slug: string;
  status: OrganizationStatus;
  members_count: number;
  incidents_count: number;
  owner: PlatformOrganizationOwner | null;
  created_at: string;
  updated_at: string;
}

export interface PlatformOrganizationDetail extends PlatformOrganization {
  recent_audit_logs: PlatformOrganizationAuditLog[];
  message?: string;
}

export interface PlatformOrganizationMetrics {
  total: number;
  active: number;
  suspended: number;
  archived: number;
}

export interface PlatformOrganizationListResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: PlatformOrganization[];
}

export interface PlatformOrganizationFilterParams {
  search?: string;
  status?: string;
  ordering?: string;
  page?: number;
  page_size?: number;
}

export interface PlatformOrganizationStatusAction {
  reason?: string;
}

// ── Phase 01C: Platform Administrator Management ─────────────────────────────

export interface PlatformAdministrator {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  is_staff: boolean;
  is_superuser: boolean;
  is_active: boolean;
  last_login: string | null;
  created_at: string;
  message?: string;
}

export interface PlatformAdminMetrics {
  total_admins: number;
  superusers: number;
  staff: number;
  active: number;
}

export interface PlatformAdministratorListResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: PlatformAdministrator[];
}

export interface PlatformAdministratorFilterParams {
  search?: string;
  role?: string;
  is_active?: boolean;
  ordering?: string;
  page?: number;
  page_size?: number;
}

export interface CreatePlatformAdminRequest {
  email: string;
  password?: string;
  first_name?: string;
  last_name?: string;
  is_superuser?: boolean;
}

export interface UpdatePlatformAdminRequest {
  is_superuser?: boolean;
  is_staff?: boolean;
  is_active?: boolean;
}

