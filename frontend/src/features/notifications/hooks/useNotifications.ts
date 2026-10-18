/**
 * Notification hooks for PulseDesk.
 *
 * TanStack Query integration for the notification API. Notifications are
 * user-scoped, so query keys are NOT organization-scoped (matching the
 * backend URL structure).
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as notificationService from '../services/notificationService';
import type { NotificationFilterParams } from '../types/notification.types';

/**
 * Query key factory for notification queries.
 */
const baseNotificationKey = ['notifications'] as const;

export const notificationKeys = {
  all: baseNotificationKey,
  list: (filters?: NotificationFilterParams | boolean) => [
    ...baseNotificationKey,
    'list',
    typeof filters === 'boolean' ? { unreadOnly: filters } : (filters ?? {}),
  ] as const,
  unreadCount: (organizationId?: string) => [
    ...baseNotificationKey,
    'unread-count',
    organizationId ?? 'all',
  ] as const,
  detail: (id: string) => [...baseNotificationKey, 'detail', id] as const,
};

/**
 * Hook to list notifications for the authenticated user.
 * Supports passing either a boolean (unreadOnly) or a full NotificationFilterParams object.
 */
export function useNotifications(filters: NotificationFilterParams | boolean = false) {
  const normalizedParams: NotificationFilterParams =
    typeof filters === 'boolean' ? { unread_only: filters } : filters;

  return useQuery({
    queryKey: notificationKeys.list(filters),
    queryFn: () => notificationService.getNotifications(normalizedParams),
    staleTime: 30000,
    gcTime: 300000,
  });
}

/**
 * Hook to get details of a specific notification.
 */
export function useNotification(notificationId: string | null) {
  return useQuery({
    queryKey: notificationKeys.detail(notificationId ?? ''),
    queryFn: () => notificationService.getNotification(notificationId!),
    enabled: !!notificationId,
    staleTime: 60000,
  });
}

/**
 * Hook to get the unread notification count.
 */
export function useUnreadNotificationCount(organizationId?: string) {
  return useQuery({
    queryKey: notificationKeys.unreadCount(organizationId),
    queryFn: () =>
      notificationService.getUnreadNotificationCount(
        organizationId ? { organization_id: organizationId } : undefined
      ),
    staleTime: 15000,
    gcTime: 60000,
    refetchInterval: 60000,
  });
}

/**
 * Update a notification's read status and invalidate related queries.
 */
function useInvalidateNotifications() {
  const queryClient = useQueryClient();
  return {
    invalidate: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  };
}

/**
 * Hook to mark a single notification as read/unread.
 */
export function useMarkNotificationRead() {
  const { invalidate } = useInvalidateNotifications();
  return useMutation({
    mutationFn: ({ id, read }: { id: string; read: boolean }) =>
      read
        ? notificationService.markNotificationRead(id)
        : notificationService.markNotificationUnread(id),
    onSuccess: invalidate,
  });
}

/**
 * Hook to mark all notifications as read.
 */
export function useMarkAllNotificationsRead() {
  const { invalidate } = useInvalidateNotifications();
  return useMutation({
    mutationFn: (params?: { organization_id?: string }) =>
      notificationService.markAllNotificationsRead(params),
    onSuccess: invalidate,
  });
}

/**
 * Hook to delete a notification.
 */
export function useDeleteNotification() {
  const { invalidate } = useInvalidateNotifications();
  return useMutation({
    mutationFn: (id: string) => notificationService.deleteNotification(id),
    onSuccess: invalidate,
  });
}

// ---------------------------------------------------------------------------
// Preferences Hooks
// ---------------------------------------------------------------------------

export const preferenceKeys = {
  current: (orgId?: string | null) => ['notification-preferences', orgId ?? 'global'] as const,
};

export function useCurrentNotificationPreferences(organizationId?: string | null) {
  return useQuery({
    queryKey: preferenceKeys.current(organizationId),
    queryFn: () => notificationService.getCurrentPreferences(organizationId),
    staleTime: 60000,
  });
}

export function useUpdateNotificationPreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { email_enabled?: boolean; in_app_enabled?: boolean; organization_id?: string | null }) =>
      notificationService.updateCurrentPreferences(data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: preferenceKeys.current(variables.organization_id),
      });
    },
  });
}

// ---------------------------------------------------------------------------
// Platform Admin Delivery & Communication Hooks
// ---------------------------------------------------------------------------

export const platformNotificationKeys = {
  all: ['platform-notifications'] as const,
  deliveries: (params?: Record<string, unknown>) => ['platform-notifications', 'deliveries', params ?? {}] as const,
  metrics: ['platform-notifications', 'metrics'] as const,
  templates: ['platform-notifications', 'templates'] as const,
};

export function usePlatformDeliveries(params?: {
  status?: string;
  channel?: string;
  organization_id?: string;
  notification_type?: string;
  search?: string;
  page?: number;
}) {
  return useQuery({
    queryKey: platformNotificationKeys.deliveries(params),
    queryFn: () => notificationService.getPlatformDeliveries(params),
    staleTime: 15000,
  });
}

export function usePlatformDeliveryMetrics() {
  return useQuery({
    queryKey: platformNotificationKeys.metrics,
    queryFn: () => notificationService.getPlatformDeliveryMetrics(),
    staleTime: 15000,
    refetchInterval: 30000,
  });
}

export function useRetryDelivery() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (deliveryId?: string) => notificationService.retryPlatformDelivery(deliveryId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: platformNotificationKeys.all });
    },
  });
}

export function usePlatformTemplates() {
  return useQuery({
    queryKey: platformNotificationKeys.templates,
    queryFn: () => notificationService.getPlatformTemplates(),
    staleTime: 300000,
  });
}

export function usePreviewTemplate() {
  return useMutation({
    mutationFn: ({
      notificationType,
      customContext,
    }: {
      notificationType: string;
      customContext?: Record<string, unknown>;
    }) => notificationService.previewPlatformTemplate(notificationType, customContext),
  });
}

export function useTestSendTemplate() {
  return useMutation({
    mutationFn: ({
      notificationType,
      targetEmail,
      channels,
    }: {
      notificationType: string;
      targetEmail?: string;
      channels?: string[];
    }) => notificationService.testSendPlatformTemplate(notificationType, targetEmail, channels),
  });
}

export function useBroadcastNotification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: import('../types/notification.types').PlatformBroadcastPayload) =>
      notificationService.broadcastPlatformNotification(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: platformNotificationKeys.all });
    },
  });
}


