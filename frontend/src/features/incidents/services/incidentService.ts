/**
 * Incident service for PulseDesk.
 * 
 * Handles all incident-related API calls using the existing API client.
 * Based on backend API contract in backend/apps/incidents/
 */

import { api } from '../../../api/client';
import type {
  IncidentListResponse,
  Incident,
  CreateIncidentRequest,
  UpdateIncidentRequest,
  IncidentCategory,
  CreateCategoryRequest,
  UpdateCategoryRequest,
  IncidentWatchersResponse,
  TimelineEvent,
  BulkActionRequest,
  BulkActionResponse,
  CloneIncidentRequest,
  IncidentRelationship,
  CreateRelationshipRequest,
  MergeIncidentsRequest,
  MergeIncidentsResponse,
  DuplicateDetectionRequest,
  DuplicateDetectionResponse,
  IncidentTemplate,
  CreateTemplateRequest,
  UpdateTemplateRequest,
  RecurringIncidentSchedule,
  CreateRecurringScheduleRequest,
  UpdateRecurringScheduleRequest,
  CustomFieldDefinition,
  CreateCustomFieldRequest,
  UpdateCustomFieldRequest,
} from '../types/incident.types';

/**
 * Build organization-scoped URL for incidents
 */
function getIncidentsBaseUrl(organizationId: string): string {
  return `/api/v1/organizations/${organizationId}/incidents`;
}

/**
 * Build organization-scoped URL for incident categories
 */
function getCategoriesBaseUrl(organizationId: string): string {
  return `/api/v1/organizations/${organizationId}/incident-categories`;
}

/**
 * Build organization-scoped URL for incident templates
 */
function getTemplatesBaseUrl(organizationId: string): string {
  return `/api/v1/organizations/${organizationId}/incident-templates`;
}

/**
 * Build organization-scoped URL for recurring incident schedules
 */
function getRecurringSchedulesBaseUrl(organizationId: string): string {
  return `/api/v1/organizations/${organizationId}/recurring-schedules`;
}

/**
 * Build organization-scoped URL for custom fields
 */
function getCustomFieldsBaseUrl(organizationId: string): string {
  return `/api/v1/organizations/${organizationId}/custom-fields`;
}

/**
 * List incidents for an organization with optional filtering and pagination
 * GET /api/v1/organizations/<organization_id>/incidents/
 */
export async function getIncidents(
  organizationId: string,
  params?: {
    search?: string;
    status?: string;
    priority?: string;
    assignee?: string;
    category?: string;
    created_after?: string;
    created_before?: string;
    sla_state?: string;
    ordering?: string;
    page?: number;
    page_size?: number;
  }
): Promise<IncidentListResponse> {
  const url = `${getIncidentsBaseUrl(organizationId)}/`;
  return api.get<IncidentListResponse>(url, { params });
}

/**
 * Create a new incident
 * POST /api/v1/organizations/<organization_id>/incidents/
 */
export async function createIncident(
  organizationId: string,
  data: CreateIncidentRequest
): Promise<Incident> {
  const url = `${getIncidentsBaseUrl(organizationId)}/`;
  return api.post<Incident>(url, data);
}

/**
 * Get incident detail by ID
 * GET /api/v1/organizations/<organization_id>/incidents/<incident_id>/
 */
export async function getIncident(
  organizationId: string,
  incidentId: string
): Promise<Incident> {
  const url = `${getIncidentsBaseUrl(organizationId)}/${incidentId}/`;
  return api.get<Incident>(url);
}

/**
 * Update an incident
 * PATCH /api/v1/organizations/<organization_id>/incidents/<incident_id>/
 */
export async function updateIncident(
  organizationId: string,
  incidentId: string,
  data: UpdateIncidentRequest
): Promise<Incident> {
  const url = `${getIncidentsBaseUrl(organizationId)}/${incidentId}/`;
  return api.patch<Incident>(url, data);
}

/**
 * List incident categories for an organization
 * GET /api/v1/organizations/<organization_id>/incident-categories/
 */
export async function getIncidentCategories(
  organizationId: string,
  paramsOrActive?: boolean | { is_active?: boolean }
): Promise<IncidentCategory[]> {
  const url = `${getCategoriesBaseUrl(organizationId)}/`;
  const params =
    typeof paramsOrActive === 'boolean'
      ? { is_active: paramsOrActive }
      : paramsOrActive;
  return api.get<IncidentCategory[]>(url, { params });
}

/**
 * Get incident category detail
 * GET /api/v1/organizations/<organization_id>/incident-categories/<category_id>/
 */
export async function getIncidentCategory(
  organizationId: string,
  categoryId: string
): Promise<IncidentCategory> {
  const url = `${getCategoriesBaseUrl(organizationId)}/${categoryId}/`;
  return api.get<IncidentCategory>(url);
}

/**
 * Create a new incident category
 * POST /api/v1/organizations/<organization_id>/incident-categories/
 */
export async function createIncidentCategory(
  organizationId: string,
  data: CreateCategoryRequest
): Promise<IncidentCategory> {
  const url = `${getCategoriesBaseUrl(organizationId)}/`;
  return api.post<IncidentCategory>(url, data);
}

/**
 * Update an incident category
 * PATCH /api/v1/organizations/<organization_id>/incident-categories/<category_id>/
 */
export async function updateIncidentCategory(
  organizationId: string,
  categoryId: string,
  data: UpdateCategoryRequest
): Promise<IncidentCategory> {
  const url = `${getCategoriesBaseUrl(organizationId)}/${categoryId}/`;
  return api.patch<IncidentCategory>(url, data);
}

/**
 * Get incident unified activity timeline
 * GET /api/v1/organizations/<organization_id>/incidents/<incident_id>/timeline/
 */
export async function getIncidentTimeline(
  organizationId: string,
  incidentId: string,
  params?: {
    category?: string;
    ordering?: string;
  }
): Promise<TimelineEvent[]> {
  const url = `${getIncidentsBaseUrl(organizationId)}/${incidentId}/timeline/`;
  return api.get<TimelineEvent[]>(url, { params });
}

/**
 * Get incident watchers list and current user watching status
 * GET /api/v1/organizations/<organization_id>/incidents/<incident_id>/watchers/
 */
export async function getIncidentWatchers(
  organizationId: string,
  incidentId: string
): Promise<IncidentWatchersResponse> {
  const url = `${getIncidentsBaseUrl(organizationId)}/${incidentId}/watchers/`;
  return api.get<IncidentWatchersResponse>(url);
}

/**
 * Toggle incident watch status or subscribe/unsubscribe specific user
 * POST /api/v1/organizations/<organization_id>/incidents/<incident_id>/watch/
 */
export async function toggleIncidentWatch(
  organizationId: string,
  incidentId: string,
  data?: {
    watch?: boolean;
    user_id?: string;
  }
): Promise<IncidentWatchersResponse> {
  const url = `${getIncidentsBaseUrl(organizationId)}/${incidentId}/watch/`;
  return api.post<IncidentWatchersResponse>(url, data ?? {});
}

// ============================================================================
// Phase 07: Advanced Incident Operations Services
// ============================================================================

/**
 * Bulk action operations on multiple incidents
 * POST /api/v1/organizations/<organization_id>/incidents/bulk/
 */
export async function bulkIncidentAction(
  organizationId: string,
  data: BulkActionRequest
): Promise<BulkActionResponse> {
  const url = `${getIncidentsBaseUrl(organizationId)}/bulk/`;
  return api.post<BulkActionResponse>(url, data);
}

/**
 * Clone an incident with overrides
 * POST /api/v1/organizations/<organization_id>/incidents/<incident_id>/clone/
 */
export async function cloneIncident(
  organizationId: string,
  incidentId: string,
  data?: CloneIncidentRequest
): Promise<Incident> {
  const url = `${getIncidentsBaseUrl(organizationId)}/${incidentId}/clone/`;
  return api.post<Incident>(url, data ?? {});
}

/**
 * Merge secondary incidents into a primary incident
 * POST /api/v1/organizations/<organization_id>/incidents/<incident_id>/merge/
 */
export async function mergeIncidents(
  organizationId: string,
  primaryIncidentId: string,
  data: MergeIncidentsRequest
): Promise<MergeIncidentsResponse> {
  const url = `${getIncidentsBaseUrl(organizationId)}/${primaryIncidentId}/merge/`;
  return api.post<MergeIncidentsResponse>(url, data);
}

/**
 * Get relationships for an incident
 * GET /api/v1/organizations/<organization_id>/incidents/<incident_id>/relationships/
 */
export async function getIncidentRelationships(
  organizationId: string,
  incidentId: string
): Promise<IncidentRelationship[]> {
  const url = `${getIncidentsBaseUrl(organizationId)}/${incidentId}/relationships/`;
  return api.get<IncidentRelationship[]>(url);
}

/**
 * Create a relationship between two incidents
 * POST /api/v1/organizations/<organization_id>/incidents/<incident_id>/relationships/
 */
export async function createIncidentRelationship(
  organizationId: string,
  incidentId: string,
  data: CreateRelationshipRequest
): Promise<IncidentRelationship> {
  const url = `${getIncidentsBaseUrl(organizationId)}/${incidentId}/relationships/`;
  return api.post<IncidentRelationship>(url, data);
}

/**
 * Delete an incident relationship
 * DELETE /api/v1/organizations/<organization_id>/incidents/<incident_id>/relationships/<relationship_id>/
 */
export async function deleteIncidentRelationship(
  organizationId: string,
  incidentId: string,
  relationshipId: string
): Promise<void> {
  const url = `${getIncidentsBaseUrl(organizationId)}/${incidentId}/relationships/${relationshipId}/`;
  return api.delete<void>(url);
}

/**
 * Detect duplicates pre-creation or ad-hoc
 * GET /api/v1/organizations/<organization_id>/incidents/detect-duplicates/
 */
export async function detectDuplicates(
  organizationId: string,
  data: DuplicateDetectionRequest
): Promise<DuplicateDetectionResponse> {
  const url = `${getIncidentsBaseUrl(organizationId)}/detect-duplicates/`;
  return api.get<DuplicateDetectionResponse>(url, { params: data });
}

/**
 * Get duplicate candidates for an existing incident
 * GET /api/v1/organizations/<organization_id>/incidents/<incident_id>/duplicates/
 */
export async function getIncidentDuplicates(
  organizationId: string,
  incidentId: string
): Promise<DuplicateDetectionResponse> {
  const url = `${getIncidentsBaseUrl(organizationId)}/${incidentId}/duplicates/`;
  return api.get<DuplicateDetectionResponse>(url);
}

/**
 * List incident templates
 * GET /api/v1/organizations/<organization_id>/incident-templates/
 */
export async function getIncidentTemplates(
  organizationId: string,
  isActive?: boolean
): Promise<IncidentTemplate[]> {
  const url = `${getTemplatesBaseUrl(organizationId)}/`;
  const params = isActive !== undefined ? { is_active: isActive } : undefined;
  return api.get<IncidentTemplate[]>(url, { params });
}

/**
 * Create an incident template
 * POST /api/v1/organizations/<organization_id>/incident-templates/
 */
export async function createIncidentTemplate(
  organizationId: string,
  data: CreateTemplateRequest
): Promise<IncidentTemplate> {
  const url = `${getTemplatesBaseUrl(organizationId)}/`;
  return api.post<IncidentTemplate>(url, data);
}

/**
 * Update an incident template
 * PATCH /api/v1/organizations/<organization_id>/incident-templates/<template_id>/
 */
export async function updateIncidentTemplate(
  organizationId: string,
  templateId: string,
  data: UpdateTemplateRequest
): Promise<IncidentTemplate> {
  const url = `${getTemplatesBaseUrl(organizationId)}/${templateId}/`;
  return api.patch<IncidentTemplate>(url, data);
}

/**
 * Delete an incident template
 * DELETE /api/v1/organizations/<organization_id>/incident-templates/<template_id>/
 */
export async function deleteIncidentTemplate(
  organizationId: string,
  templateId: string
): Promise<void> {
  const url = `${getTemplatesBaseUrl(organizationId)}/${templateId}/`;
  return api.delete<void>(url);
}

/**
 * List recurring incident schedules
 * GET /api/v1/organizations/<organization_id>/recurring-schedules/
 */
export async function getRecurringSchedules(
  organizationId: string,
  isActive?: boolean
): Promise<RecurringIncidentSchedule[]> {
  const url = `${getRecurringSchedulesBaseUrl(organizationId)}/`;
  const params = isActive !== undefined ? { is_active: isActive } : undefined;
  return api.get<RecurringIncidentSchedule[]>(url, { params });
}

/**
 * Create a recurring incident schedule
 * POST /api/v1/organizations/<organization_id>/recurring-schedules/
 */
export async function createRecurringSchedule(
  organizationId: string,
  data: CreateRecurringScheduleRequest
): Promise<RecurringIncidentSchedule> {
  const url = `${getRecurringSchedulesBaseUrl(organizationId)}/`;
  return api.post<RecurringIncidentSchedule>(url, data);
}

/**
 * Update a recurring incident schedule
 * PATCH /api/v1/organizations/<organization_id>/recurring-schedules/<schedule_id>/
 */
export async function updateRecurringSchedule(
  organizationId: string,
  scheduleId: string,
  data: UpdateRecurringScheduleRequest
): Promise<RecurringIncidentSchedule> {
  const url = `${getRecurringSchedulesBaseUrl(organizationId)}/${scheduleId}/`;
  return api.patch<RecurringIncidentSchedule>(url, data);
}

/**
 * Delete a recurring incident schedule
 * DELETE /api/v1/organizations/<organization_id>/recurring-schedules/<schedule_id>/
 */
export async function deleteRecurringSchedule(
  organizationId: string,
  scheduleId: string
): Promise<void> {
  const url = `${getRecurringSchedulesBaseUrl(organizationId)}/${scheduleId}/`;
  return api.delete<void>(url);
}

/**
 * Manually trigger a recurring incident schedule
 * POST /api/v1/organizations/<organization_id>/recurring-schedules/<schedule_id>/trigger/
 */
export async function triggerRecurringSchedule(
  organizationId: string,
  scheduleId: string
): Promise<Incident> {
  const url = `${getRecurringSchedulesBaseUrl(organizationId)}/${scheduleId}/trigger/`;
  return api.post<Incident>(url, {});
}

/**
 * List custom field definitions
 * GET /api/v1/organizations/<organization_id>/custom-fields/
 */
export async function getCustomFields(
  organizationId: string,
  isActive?: boolean
): Promise<CustomFieldDefinition[]> {
  const url = `${getCustomFieldsBaseUrl(organizationId)}/`;
  const params = isActive !== undefined ? { is_active: isActive } : undefined;
  return api.get<CustomFieldDefinition[]>(url, { params });
}

/**
 * Create a custom field definition
 * POST /api/v1/organizations/<organization_id>/custom-fields/
 */
export async function createCustomField(
  organizationId: string,
  data: CreateCustomFieldRequest
): Promise<CustomFieldDefinition> {
  const url = `${getCustomFieldsBaseUrl(organizationId)}/`;
  return api.post<CustomFieldDefinition>(url, data);
}

/**
 * Update a custom field definition
 * PATCH /api/v1/organizations/<organization_id>/custom-fields/<field_id>/
 */
export async function updateCustomField(
  organizationId: string,
  fieldId: string,
  data: UpdateCustomFieldRequest
): Promise<CustomFieldDefinition> {
  const url = `${getCustomFieldsBaseUrl(organizationId)}/${fieldId}/`;
  return api.patch<CustomFieldDefinition>(url, data);
}

/**
 * Delete a custom field definition
 * DELETE /api/v1/organizations/<organization_id>/custom-fields/<field_id>/
 */
export async function deleteCustomField(
  organizationId: string,
  fieldId: string
): Promise<void> {
  const url = `${getCustomFieldsBaseUrl(organizationId)}/${fieldId}/`;
  return api.delete<void>(url);
}
