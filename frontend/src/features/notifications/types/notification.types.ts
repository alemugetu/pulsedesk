/**
 * Notification types for PulseDesk.
 *
 * TypeScript models matching the backend Notification API contract
 * (backend/apps/notifications). Notifications are user-scoped (not
 * organization-scoped in the URL). The NotificationViewSet enforces
 * user-level isolation on every endpoint.
 */

/**
 * Notification type enum matching backend NotificationType
 */
export type NotificationType =
  | 'SLA_WARNING'
  | 'SLA_BREACH'
  | 'ESCALATION_TRIGGERED'
  | 'INCIDENT_ASSIGNED'
  | 'WELCOME'
  | 'USER_INVITATION'
  | 'PASSWORD_RESET'
  | 'SECURITY_ALERT'
  | 'SUBSCRIPTION_ACTIVATED'
  | 'SUBSCRIPTION_UPGRADED'
  | 'PAYMENT_RECEIVED'
  | 'PAYMENT_REJECTED'
  | 'PAYMENT_REVIEW_REQUIRED'
  | 'ORGANIZATION_STATUS_CHANGED'
  | 'SYSTEM_ANNOUNCEMENT';

/**
 * Notification category for high-level filtering
 */
export type NotificationCategory =
  | 'all'
  | 'unread'
  | 'operational'
  | 'billing'
  | 'security'
  | 'system';

/**
 * Notification severity enum matching backend NotificationSeverity
 */
export type NotificationSeverity = 'INFO' | 'WARNING' | 'CRITICAL';

export interface NotificationItem {
  id: string;
  notification_type: NotificationType;
  title: string;
  severity: NotificationSeverity;
  is_read: boolean;
  created_at: string;
  read_at?: string | null;
  organization?: string | null;
  organization_name?: string | null;
  incident_id?: string | null;
  message?: string;
}

export interface NotificationFilterParams {
  unread_only?: boolean;
  category?: NotificationCategory | string;
  search?: string;
  notification_type?: NotificationType | string;
  severity?: NotificationSeverity | string;
  organization_id?: string;
}

/**
 * Paginated response from notification list endpoint.
 */
export interface PaginatedNotificationResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: NotificationItem[];
}

/**
 * Full notification detail (NotificationSerializer).
 */
export interface Notification {
  id: string;
  organization: string;
  recipient: string;
  notification_type: NotificationType;
  title: string;
  message: string;
  severity: NotificationSeverity;
  incident_id: string | null;
  escalation_event_id: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

/**
 * Response from mark_read / mark_unread endpoints.
 */
export interface MarkNotificationReadResponse {
  message: string;
  notification: Notification;
}

/**
 * Response from mark_all_read endpoint.
 */
export interface MarkAllReadResponse {
  message: string;
  count: number;
}

/**
 * Response from unread_count endpoint.
 */
export interface UnreadCountResponse {
  unread_count: number;
}

/**
 * User notification preferences per organization or global.
 */
export interface NotificationPreference {
  id: string;
  organization: string | null;
  organization_name: string;
  user: string;
  email_enabled: boolean;
  in_app_enabled: boolean;
}

/**
 * Notification delivery record for monitoring.
 */
export interface NotificationDelivery {
  id: string;
  notification_id: string;
  notification_title: string;
  notification_type: string;
  recipient_email: string;
  organization_id: string | null;
  organization_name: string;
  channel: 'EMAIL' | 'IN_APP';
  status: 'PENDING' | 'SENT' | 'FAILED';
  error_message: string;
  delivered_at: string | null;
  retry_count: number;
  created_at: string;
  updated_at: string;
}

export interface PaginatedDeliveryResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: NotificationDelivery[];
}

/**
 * Delivery monitoring metrics and health analytics.
 */
export interface NotificationDeliveryMetrics {
  total_deliveries: number;
  sent_count: number;
  failed_count: number;
  pending_count: number;
  success_rate_percent: number;
  email_total: number;
  email_sent: number;
  email_failed: number;
  in_app_total: number;
  in_app_sent: number;
  in_app_failed: number;
}

/**
 * Notification template catalogue item.
 */
export interface NotificationTemplate {
  notification_type: string;
  name: string;
  category: string;
  description: string;
  subject_template: string;
  template_prefix: string;
  supported_channels: string[];
  sample_context?: Record<string, unknown>;
}

/**
 * Response from template preview endpoint.
 */
export interface TemplatePreviewResponse {
  notification_type: string;
  subject: string;
  html_content: string;
  text_content: string;
}

/**
 * Payload for platform administrator broadcast.
 */
export interface PlatformBroadcastPayload {
  title: string;
  message: string;
  severity?: 'INFO' | 'WARNING' | 'CRITICAL';
  organization_id?: string | null;
  send_email?: boolean;
}

