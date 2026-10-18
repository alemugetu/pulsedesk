/**
 * Notification service for PulseDesk.
 *
 * Handles notification API calls using the existing shared API client.
 * Based on the backend Notification API contract:
 *
 * - GET  /api/v1/notifications/                    List
 * - GET  /api/v1/notifications/<pk>/               Detail
 * - PATCH /api/v1/notifications/<pk>/              Update (is_read only)
 * - DELETE /api/v1/notifications/<pk>/             Delete
 * - PATCH /api/v1/notifications/<pk>/mark_read/    Mark read
 * - PATCH /api/v1/notifications/<pk>/mark_unread/  Mark unread
 * - POST /api/v1/notifications/mark_all_read/      Mark all read
 * - GET  /api/v1/notifications/unread_count/       Unread count
 *
 * Notifications are NOT organization-scoped in the URL; the backend scopes
 * them to the authenticated user.
 */

import { api } from '../../../api/client';
import type {
  Notification,
  NotificationItem,
  NotificationFilterParams,
  MarkNotificationReadResponse,
  MarkAllReadResponse,
  UnreadCountResponse,
} from '../types/notification.types';

const BASE_URL = '/api/v1/notifications';

/**
 * List notifications for the authenticated user.
 * GET /api/v1/notifications/
 */
export async function getNotifications(
  params?: NotificationFilterParams
): Promise<NotificationItem[]> {
  const queryParams: Record<string, string | boolean> = {};

  if (params?.unread_only) {
    queryParams.unread_only = true;
  }
  if (params?.category && params.category !== 'all' && params.category !== 'unread') {
    queryParams.category = params.category;
  }
  if (params?.search?.trim()) {
    queryParams.search = params.search.trim();
  }
  if (params?.notification_type) {
    queryParams.notification_type = params.notification_type;
  }
  if (params?.severity) {
    queryParams.severity = params.severity;
  }
  if (params?.organization_id) {
    queryParams.organization_id = params.organization_id;
  }

  const response = await api.get<NotificationItem[] | { results: NotificationItem[] }>(`${BASE_URL}/`, {
    params: queryParams,
  });

  if (Array.isArray(response)) {
    return response;
  }
  if (response && Array.isArray((response as { results: NotificationItem[] }).results)) {
    return (response as { results: NotificationItem[] }).results;
  }
  return [];
}

/**
 * Get a single notification by ID.
 * GET /api/v1/notifications/<pk>/
 */
export async function getNotification(notificationId: string): Promise<Notification> {
  return api.get<Notification>(`${BASE_URL}/${notificationId}/`);
}

/**
 * Mark a notification as read.
 * PATCH /api/v1/notifications/<pk>/mark_read/
 */
export async function markNotificationRead(notificationId: string): Promise<MarkNotificationReadResponse> {
  return api.patch<MarkNotificationReadResponse>(`${BASE_URL}/${notificationId}/mark_read/`);
}

/**
 * Mark a notification as unread.
 * PATCH /api/v1/notifications/<pk>/mark_unread/
 */
export async function markNotificationUnread(notificationId: string): Promise<MarkNotificationReadResponse> {
  return api.patch<MarkNotificationReadResponse>(`${BASE_URL}/${notificationId}/mark_unread/`);
}

/**
 * Mark all notifications as read (optionally scoped to organization).
 * POST /api/v1/notifications/mark_all_read/
 */
export async function markAllNotificationsRead(params?: {
  organization_id?: string;
}): Promise<MarkAllReadResponse> {
  return api.post<MarkAllReadResponse>(`${BASE_URL}/mark_all_read/`, undefined, {
    params: params?.organization_id ? { organization_id: params.organization_id } : {},
  });
}

/**
 * Get the unread notification count for the authenticated user.
 * GET /api/v1/notifications/unread_count/
 */
export async function getUnreadNotificationCount(params?: {
  organization_id?: string;
}): Promise<UnreadCountResponse> {
  return api.get<UnreadCountResponse>(`${BASE_URL}/unread_count/`, {
    params: params?.organization_id ? { organization_id: params.organization_id } : {},
  });
}

/**
 * Delete a notification.
 * DELETE /api/v1/notifications/<pk>/
 */
export async function deleteNotification(notificationId: string): Promise<void> {
  return api.delete<void>(`${BASE_URL}/${notificationId}/`);
}

// ---------------------------------------------------------------------------
// Notification Preferences API
// ---------------------------------------------------------------------------

const PREFERENCES_URL = '/api/v1/notifications/preferences';

/**
 * Get current notification preferences for the active organization or global account.
 * GET /api/v1/notifications/preferences/current/?organization_id=...
 */
export async function getCurrentPreferences(
  organizationId?: string | null
): Promise<import('../types/notification.types').NotificationPreference> {
  return api.get<import('../types/notification.types').NotificationPreference>(
    `${PREFERENCES_URL}/current/`,
    {
      params: organizationId ? { organization_id: organizationId } : {},
    }
  );
}

/**
 * Update current notification preferences.
 * PATCH /api/v1/notifications/preferences/current/
 */
export async function updateCurrentPreferences(data: {
  email_enabled?: boolean;
  in_app_enabled?: boolean;
  organization_id?: string | null;
}): Promise<import('../types/notification.types').NotificationPreference> {
  return api.patch<import('../types/notification.types').NotificationPreference>(
    `${PREFERENCES_URL}/current/`,
    data
  );
}

// ---------------------------------------------------------------------------
// Platform Administration Notification & Delivery API
// ---------------------------------------------------------------------------

const PLATFORM_URL = '/api/v1/platform/notifications';

/**
 * List notification deliveries across all organizations.
 * GET /api/v1/platform/notifications/deliveries/
 */
export async function getPlatformDeliveries(params?: {
  status?: string;
  channel?: string;
  organization_id?: string;
  notification_type?: string;
  search?: string;
  page?: number;
}): Promise<import('../types/notification.types').PaginatedDeliveryResponse> {
  return api.get<import('../types/notification.types').PaginatedDeliveryResponse>(
    `${PLATFORM_URL}/deliveries/`,
    { params }
  );
}

/**
 * Get aggregated delivery monitoring metrics.
 * GET /api/v1/platform/notifications/deliveries/metrics/
 */
export async function getPlatformDeliveryMetrics(): Promise<
  import('../types/notification.types').NotificationDeliveryMetrics
> {
  return api.get<import('../types/notification.types').NotificationDeliveryMetrics>(
    `${PLATFORM_URL}/deliveries/metrics/`
  );
}

/**
 * Retry failed notification deliveries.
 * POST /api/v1/platform/notifications/deliveries/retry/
 */
export async function retryPlatformDelivery(deliveryId?: string): Promise<{
  message: string;
  success?: boolean;
  status?: string;
  retried_count?: number;
}> {
  return api.post(`${PLATFORM_URL}/deliveries/retry/`, {
    ...(deliveryId ? { delivery_id: deliveryId } : {}),
  });
}

/**
 * Get notification templates catalogue.
 * GET /api/v1/platform/notifications/templates/
 */
export async function getPlatformTemplates(): Promise<
  import('../types/notification.types').NotificationTemplate[]
> {
  return api.get<import('../types/notification.types').NotificationTemplate[]>(
    `${PLATFORM_URL}/templates/`
  );
}

/**
 * Preview a template with sample or custom context.
 * POST /api/v1/platform/notifications/templates/preview/
 */
export async function previewPlatformTemplate(
  notificationType: string,
  customContext?: Record<string, unknown>
): Promise<import('../types/notification.types').TemplatePreviewResponse> {
  return api.post<import('../types/notification.types').TemplatePreviewResponse>(
    `${PLATFORM_URL}/templates/preview/`,
    {
      notification_type: notificationType,
      custom_context: customContext || {},
    }
  );
}

/**
 * Send a test notification to verify delivery pipelines.
 * POST /api/v1/platform/notifications/templates/test-send/
 */
export async function testSendPlatformTemplate(
  notificationType: string,
  targetEmail?: string,
  channels?: string[]
): Promise<{ message: string; notification_id: string; channels: string[] }> {
  return api.post(`${PLATFORM_URL}/templates/test-send/`, {
    notification_type: notificationType,
    target_email: targetEmail || '',
    channels: channels || ['EMAIL', 'IN_APP'],
  });
}

/**
 * Dispatch a system broadcast announcement.
 * POST /api/v1/platform/notifications/broadcast/
 */
export async function broadcastPlatformNotification(
  payload: import('../types/notification.types').PlatformBroadcastPayload
): Promise<{ message: string; recipients_count: number }> {
  return api.post(`${PLATFORM_URL}/broadcast/`, payload);
}


