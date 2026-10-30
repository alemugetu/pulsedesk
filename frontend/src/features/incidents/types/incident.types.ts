/**
 * Incident types for PulseDesk.
 * 
 * TypeScript models matching the backend Incident API contract.
 * Based on backend models and serializers in backend/apps/incidents/
 */

import type { SLAState, IncidentSLASummary } from '../../sla/types/sla.types';

/**
 * Incident status enum matching backend IncidentStatus
 */
export type IncidentStatus = 'OPEN' | 'ACKNOWLEDGED' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';

/**
 * Incident priority enum matching backend IncidentPriority
 */
export type IncidentPriority = 'P1' | 'P2' | 'P3' | 'P4';

/**
 * ITIL incident impact enum
 */
export type IncidentImpact = 'HIGH' | 'MEDIUM' | 'LOW';

/**
 * ITIL incident urgency enum
 */
export type IncidentUrgency = 'HIGH' | 'MEDIUM' | 'LOW';

/**
 * Re-export SLA types for convenience
 */
export type { SLAState, IncidentSLASummary };

/**
 * Incident category model
 */
export interface IncidentCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

/**
 * Minimal incident category (for embedded in incident)
 */
export interface IncidentCategoryMinimal {
  id: string;
  name: string;
}

/**
 * User reference (reporter/assignee user)
 */
export interface UserReference {
  id: string;
  email: string;
}

/**
 * Assignee membership reference
 */
export interface AssigneeReference {
  id: string;
  user: UserReference;
}

/**
 * Full incident model
 */
export interface Incident {
  id: string;
  incident_number: string;
  title: string;
  description: string;
  status: IncidentStatus;
  priority: IncidentPriority;
  impact?: IncidentImpact;
  urgency?: IncidentUrgency;
  custom_fields?: Record<string, unknown>;
  category: IncidentCategoryMinimal | null;
  reporter: UserReference | null;
  assignee: AssigneeReference | null;
  sla: IncidentSLASummary | null;
  is_watching?: boolean;
  watchers_count?: number;
  merged_into_id?: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}

/**
 * Pagination metadata
 */
export interface PaginationMeta {
  count: number;
  next: string | null;
  previous: string | null;
  page: number;
  page_size: number;
  total_pages: number;
}

/**
 * Paginated incident list response
 */
export interface IncidentListResponse {
  results: Incident[];
  meta: PaginationMeta;
}

/**
 * Incident create request
 */
export interface CreateIncidentRequest {
  title: string;
  description?: string;
  priority?: IncidentPriority;
  impact?: IncidentImpact;
  urgency?: IncidentUrgency;
  category_id?: string | null;
  assignee_id?: string | null;
  sla_policy_id?: string | null;
  template_id?: string | null;
  custom_fields?: Record<string, unknown>;
}

/**
 * Incident update request
 */
export interface UpdateIncidentRequest {
  title?: string;
  description?: string;
  priority?: IncidentPriority;
  impact?: IncidentImpact;
  urgency?: IncidentUrgency;
  category_id?: string | null;
  assignee_id?: string | null;
  status?: IncidentStatus;
  custom_fields?: Record<string, unknown>;
}

/**
 * Incident filter state
 */
export interface IncidentFilters {
  search?: string;
  status?: IncidentStatus;
  priority?: IncidentPriority;
  assignee?: string;
  category?: string;
  created_after?: string;
  created_before?: string;
  sla_state?: SLAState;
  ordering?: string;
  page?: number;
}

/**
 * Incident category create request
 */
export interface CreateCategoryRequest {
  name: string;
  slug?: string;
  description?: string;
}

/**
 * Incident category update request
 */
export interface UpdateCategoryRequest {
  name?: string;
  description?: string;
  is_active?: boolean;
}

/**
 * API error structure
 */
export interface IncidentAPIError {
  message: string;
  field?: string;
  code?: string;
}

/**
 * Incident validation error
 */
export interface IncidentValidationError {
  title?: string[];
  description?: string[];
  priority?: string[];
  category_id?: string[];
  assignee_id?: string[];
  status?: string[];
  non_field_errors?: string[];
}

/**
 * Watcher user reference
 */
export interface IncidentWatcherUser {
  id: string;
  email: string;
  first_name?: string;
  last_name?: string;
}

/**
 * Incident watcher subscription record
 */
export interface IncidentWatcher {
  id: string;
  user: IncidentWatcherUser;
  created_at: string;
}

/**
 * Incident watchers API response
 */
export interface IncidentWatchersResponse {
  is_watching: boolean;
  watchers_count: number;
  watchers: IncidentWatcher[];
}

/**
 * Incident timeline event categories
 */
export type TimelineCategory = 'all' | 'status' | 'comment' | 'attachment' | 'system';

/**
 * Timeline actor reference
 */
export interface TimelineActor {
  id: string;
  email: string;
  first_name?: string;
  last_name?: string;
}

/**
 * Incident unified timeline / activity feed event
 */
export interface TimelineEvent {
  id: string;
  event_type: string;
  category: 'status' | 'comment' | 'attachment' | 'system' | string;
  title: string;
  description: string;
  actor: TimelineActor | null;
  created_at: string;
  is_internal: boolean;
  metadata: Record<string, unknown>;
}

// ============================================================================
// Phase 07: Advanced Incident Workflows Types
// ============================================================================

/**
 * Bulk Action Request
 */
export interface BulkActionRequest {
  incident_ids: string[];
  action: 'set_status' | 'set_priority' | 'set_assignee';
  status?: IncidentStatus;
  priority?: IncidentPriority;
  assignee_id?: string | null;
}

/**
 * Single Bulk Action Result Item
 */
export interface BulkActionResult {
  incident_id: string;
  success: boolean;
  error?: string | null;
}

/**
 * Bulk Action Response
 */
export interface BulkActionResponse {
  total: number;
  succeeded: number;
  failed: number;
  results: BulkActionResult[];
}

/**
 * Clone Incident Request
 */
export interface CloneIncidentRequest {
  title?: string;
  description?: string;
  priority?: IncidentPriority;
  category_id?: string | null;
  copy_assignee?: boolean;
  sla_policy_id?: string | null;
}

/**
 * Incident Relationship Types
 */
export type IncidentRelationshipType =
  | 'RELATES_TO'
  | 'BLOCKS'
  | 'IS_BLOCKED_BY'
  | 'DUPLICATE_OF'
  | 'CAUSED_BY'
  | 'CAUSES';

export type RelationshipType = IncidentRelationshipType;

/**
 * Minimal Incident representation in relationship contexts
 */
export interface IncidentRelationshipMinimalIncident {
  id: string;
  incident_number: string;
  title: string;
  status: IncidentStatus;
  priority: IncidentPriority;
  category: IncidentCategoryMinimal | null;
}

/**
 * Incident Relationship
 */
export interface IncidentRelationship {
  id: string;
  relationship_type: IncidentRelationshipType;
  raw_relationship_type?: string;
  is_source: boolean;
  related_incident: IncidentRelationshipMinimalIncident;
  created_by?: UserReference | null;
  created_at?: string;
}

/**
 * Create Relationship Request
 */
export interface CreateRelationshipRequest {
  target_incident_id: string;
  relationship_type: IncidentRelationshipType | string;
}

/**
 * Merge Incidents Request
 */
export interface MergeIncidentsRequest {
  secondary_incident_ids: string[];
  reason?: string;
}

/**
 * Merge Incidents Response
 */
export interface MergeIncidentsResponse {
  merged_count: number;
  merged_incident_ids: string[];
}

/**
 * Duplicate Detection Item
 */
export interface DuplicateDetectionItem {
  incident: IncidentRelationshipMinimalIncident;
  similarity_score: number;
  match_reasons: string[];
}

/**
 * Duplicate Detection Response
 */
export interface DuplicateDetectionResponse {
  results: DuplicateDetectionItem[];
}

/**
 * Duplicate Detection Pre-Creation Request
 */
export interface DuplicateDetectionRequest {
  title: string;
  description?: string;
  category_id?: string;
}

/**
 * Incident Template
 */
export interface IncidentTemplate {
  id: string;
  name: string;
  description: string;
  title_pattern: string;
  incident_description: string;
  category: IncidentCategoryMinimal | null;
  default_priority: IncidentPriority;
  is_active: boolean;
  created_by?: UserReference | null;
  created_at: string;
  updated_at: string;
}

/**
 * Create Incident Template Request
 */
export interface CreateTemplateRequest {
  name: string;
  description?: string;
  title_pattern?: string;
  incident_description?: string;
  category_id?: string | null;
  default_priority?: IncidentPriority;
  is_active?: boolean;
}

/**
 * Update Incident Template Request
 */
export interface UpdateTemplateRequest {
  name?: string;
  description?: string;
  title_pattern?: string;
  incident_description?: string;
  category_id?: string | null;
  default_priority?: IncidentPriority;
  is_active?: boolean;
}

/**
 * Recurring Frequency
 */
export type RecurringFrequency = 'DAILY' | 'WEEKLY' | 'MONTHLY';

/**
 * Recurring Incident Schedule
 */
export interface RecurringIncidentSchedule {
  id: string;
  title: string;
  description: string;
  priority: IncidentPriority;
  category: IncidentCategoryMinimal | null;
  assignee: AssigneeReference | null;
  template: { id: string; name: string } | null;
  frequency: RecurringFrequency;
  interval_count: number;
  next_run_at: string | null;
  last_run_at: string | null;
  is_active: boolean;
  created_by?: UserReference | null;
  created_at: string;
  updated_at: string;
}

/**
 * Create Recurring Schedule Request
 */
export interface CreateRecurringScheduleRequest {
  title: string;
  description?: string;
  priority?: IncidentPriority;
  category_id?: string | null;
  assignee_id?: string | null;
  template_id?: string | null;
  frequency: RecurringFrequency;
  interval_count?: number;
  next_run_at?: string | null;
}

/**
 * Update Recurring Schedule Request
 */
export interface UpdateRecurringScheduleRequest {
  title?: string;
  description?: string;
  priority?: IncidentPriority;
  category_id?: string | null;
  assignee_id?: string | null;
  template_id?: string | null;
  frequency?: RecurringFrequency;
  interval_count?: number;
  next_run_at?: string | null;
  is_active?: boolean;
}

/**
 * Custom Field Types
 */
export type CustomFieldType = 'TEXT' | 'NUMBER' | 'BOOLEAN' | 'DROPDOWN' | 'DATE';

/**
 * Custom Field Definition
 */
export interface CustomFieldDefinition {
  id: string;
  name: string;
  field_key: string;
  field_type: CustomFieldType;
  options: string[];
  is_required: boolean;
  is_active: boolean;
  default_value?: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Create Custom Field Request
 */
export interface CreateCustomFieldRequest {
  name: string;
  field_key?: string;
  field_type: CustomFieldType;
  options?: string[];
  is_required?: boolean;
  default_value?: string | null;
}

/**
 * Update Custom Field Request
 */
export interface UpdateCustomFieldRequest {
  name?: string;
  options?: string[];
  is_required?: boolean;
  is_active?: boolean;
  default_value?: string | null;
}
