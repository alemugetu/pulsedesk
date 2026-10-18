/**
 * NotificationBell component for PulseDesk application shell.
 *
 * Provides an accessible notification dropdown in the AppNavbar showing the
 * authenticated user's notifications with:
 * - Unread count badge with aria-live updates
 * - Filter toggle for unread only and category filters (Operational, Billing, Security, System)
 * - Tenant isolation: scoped to active organization
 * - Notification severity and operational type badges
 * - Click-to-navigate directly to the related route (/app/incidents/:id, /app/subscription, etc.)
 * - Mark single / mark all as read
 * - Loading, error with retry, and empty states
 * - Direct link to the dedicated full-screen Notification Center (/app/notifications)
 * - Keyboard navigation (Tab, Enter, Escape) and outside click closure
 */

import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  Loader2,
  AlertCircle,
  Inbox,
  Clock,
  AlertTriangle,
  ArrowUpRight,
  ExternalLink,
  RefreshCw,
  CreditCard,
  CheckCircle2,
  XCircle,
  FileClock,
  Sparkles,
  UserPlus,
  KeyRound,
  ShieldAlert,
  Building2,
  Megaphone,
  Zap,
  ChevronRight,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { cn } from '../../utils/cn';
import {
  useNotifications,
  useUnreadNotificationCount,
  useMarkNotificationRead,
  useMarkAllNotificationsRead,
} from '../../features/notifications/hooks/useNotifications';
import { getNotification } from '../../features/notifications/services/notificationService';
import { useCurrentOrganization } from '../../features/organizations/context/organizationContextDef';
import type {
  NotificationItem,
  NotificationType,
  NotificationSeverity,
  NotificationCategory,
} from '../../features/notifications/types/notification.types';

function formatRelativeTime(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function getNotificationTypeMeta(type: NotificationType) {
  switch (type) {
    // Operational
    case 'SLA_BREACH':
      return {
        label: 'SLA Breach',
        category: 'operational' as NotificationCategory,
        icon: AlertTriangle,
        badgeClass: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-900',
      };
    case 'SLA_WARNING':
      return {
        label: 'SLA Warning',
        category: 'operational' as NotificationCategory,
        icon: Clock,
        badgeClass: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-900',
      };
    case 'ESCALATION_TRIGGERED':
      return {
        label: 'Escalation',
        category: 'operational' as NotificationCategory,
        icon: ArrowUpRight,
        badgeClass: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-200 dark:border-purple-900',
      };
    case 'INCIDENT_ASSIGNED':
      return {
        label: 'Incident Assigned',
        category: 'operational' as NotificationCategory,
        icon: AlertCircle,
        badgeClass: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-900',
      };

    // Subscriptions & Billing
    case 'SUBSCRIPTION_ACTIVATED':
      return {
        label: 'Subscription Active',
        category: 'billing' as NotificationCategory,
        icon: CheckCircle2,
        badgeClass: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900',
      };
    case 'SUBSCRIPTION_UPGRADED':
      return {
        label: 'Plan Upgraded',
        category: 'billing' as NotificationCategory,
        icon: Zap,
        badgeClass: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-900',
      };
    case 'PAYMENT_RECEIVED':
      return {
        label: 'Payment Confirmed',
        category: 'billing' as NotificationCategory,
        icon: CreditCard,
        badgeClass: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900',
      };
    case 'PAYMENT_REJECTED':
      return {
        label: 'Payment Rejected',
        category: 'billing' as NotificationCategory,
        icon: XCircle,
        badgeClass: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-900',
      };
    case 'PAYMENT_REVIEW_REQUIRED':
      return {
        label: 'Payment In Review',
        category: 'billing' as NotificationCategory,
        icon: FileClock,
        badgeClass: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-900',
      };

    // Auth & Security
    case 'WELCOME':
      return {
        label: 'Welcome',
        category: 'security' as NotificationCategory,
        icon: Sparkles,
        badgeClass: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-200 dark:border-sky-900',
      };
    case 'USER_INVITATION':
      return {
        label: 'Team Invitation',
        category: 'security' as NotificationCategory,
        icon: UserPlus,
        badgeClass: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-900',
      };
    case 'PASSWORD_RESET':
      return {
        label: 'Password Alert',
        category: 'security' as NotificationCategory,
        icon: KeyRound,
        badgeClass: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-900',
      };
    case 'SECURITY_ALERT':
      return {
        label: 'Security Alert',
        category: 'security' as NotificationCategory,
        icon: ShieldAlert,
        badgeClass: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-900',
      };

    // Platform & System
    case 'ORGANIZATION_STATUS_CHANGED':
      return {
        label: 'Organization Status',
        category: 'system' as NotificationCategory,
        icon: Building2,
        badgeClass: 'bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-200 dark:border-violet-900',
      };
    case 'SYSTEM_ANNOUNCEMENT':
      return {
        label: 'Announcement',
        category: 'system' as NotificationCategory,
        icon: Megaphone,
        badgeClass: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-200 dark:border-cyan-900',
      };

    default:
      return {
        label: 'Operational Event',
        category: 'operational' as NotificationCategory,
        icon: Bell,
        badgeClass: 'bg-primary/10 text-primary border-primary/20',
      };
  }
}

export function getSeverityBadge(severity: NotificationSeverity) {
  switch (severity) {
    case 'CRITICAL':
      return 'bg-rose-600 text-white';
    case 'WARNING':
      return 'bg-amber-500 text-white';
    case 'INFO':
    default:
      return 'bg-secondary text-secondary-foreground';
  }
}

export function getNotificationAction(notification: NotificationItem): { label: string; url?: string } {
  if (notification.incident_id) {
    return { label: 'Open incident', url: `/app/incidents/${notification.incident_id}` };
  }
  const type = notification.notification_type;
  if (
    type === 'SUBSCRIPTION_ACTIVATED' ||
    type === 'SUBSCRIPTION_UPGRADED' ||
    type === 'PAYMENT_RECEIVED' ||
    type === 'PAYMENT_REJECTED' ||
    type === 'PAYMENT_REVIEW_REQUIRED'
  ) {
    return { label: 'View subscription', url: '/app/subscription' };
  }
  if (type === 'USER_INVITATION') {
    return { label: 'View members', url: '/app/members' };
  }
  if (type === 'PASSWORD_RESET' || type === 'SECURITY_ALERT' || type === 'WELCOME') {
    return { label: 'Account security', url: '/app/profile' };
  }
  if (type === 'ORGANIZATION_STATUS_CHANGED') {
    return { label: 'View settings', url: '/app/settings' };
  }
  return { label: 'View details' };
}

export function NotificationBell() {
  const [isOpen, setIsOpen] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<NotificationCategory | 'all'>('all');
  const [navigatingId, setNavigatingId] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();
  const currentOrg = useCurrentOrganization();

  const {
    data: allNotifications = [],
    isLoading,
    error,
    refetch,
  } = useNotifications(unreadOnly);

  const { data: unreadData } = useUnreadNotificationCount();
  const unreadCount = unreadData?.unread_count ?? 0;

  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();

  const currentOrgId = currentOrg?.id ?? null;

  // Tenant Isolation and Category Filtering
  const visibleNotifications = useMemo(() => {
    return allNotifications.filter((item) => {
      // Tenant Isolation
      if (currentOrgId && item.organization && item.organization !== currentOrgId) {
        return false;
      }
      // Category Filter
      if (selectedCategory !== 'all') {
        const meta = getNotificationTypeMeta(item.notification_type);
        if (meta.category !== selectedCategory) {
          return false;
        }
      }
      return true;
    });
  }, [allNotifications, currentOrgId, selectedCategory]);

  // Close on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  // Close on Escape
  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape' && isOpen) {
        setIsOpen(false);
        buttonRef.current?.focus();
      }
    }
    if (isOpen) {
      document.addEventListener('keydown', handleEscape);
    }
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen]);

  const handleMarkRead = (id: string, event?: React.MouseEvent) => {
    event?.stopPropagation();
    markRead.mutate({ id, read: true });
  };

  const handleMarkAllRead = () => {
    markAll.mutate();
  };

  // Click on notification to navigate
  const handleNotificationClick = useCallback(
    async (notification: NotificationItem) => {
      // 1. Mark as read immediately if not already read
      if (!notification.is_read) {
        markRead.mutate({ id: notification.id, read: true });
      }

      // 2. Check if direct action URL exists
      const action = getNotificationAction(notification);
      let targetUrl = action.url;

      // 3. Fallback: If it's an operational type without incident_id on the list item, fetch detail
      if (!targetUrl && !notification.incident_id) {
        try {
          setNavigatingId(notification.id);
          const detail = await getNotification(notification.id);
          if (detail.incident_id) {
            // Verify tenant isolation
            if (detail.organization && currentOrgId && detail.organization !== currentOrgId) {
              setNavigatingId(null);
              return;
            }
            targetUrl = `/app/incidents/${detail.incident_id}`;
          }
        } catch (err) {
          console.error('Failed to fetch notification detail for navigation:', err);
        } finally {
          setNavigatingId(null);
        }
      }

      // 4. Navigate if target exists
      if (targetUrl) {
        setIsOpen(false);
        navigate(targetUrl);
      }
    },
    [currentOrgId, markRead, navigate]
  );

  return (
    <div className="relative" ref={containerRef}>
      <Button
        ref={buttonRef}
        variant="ghost"
        size="sm"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className="relative px-2 focus-visible:ring-2 focus-visible:ring-primary"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            aria-live="polite"
            className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground shadow-sm"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
            <span className="sr-only">unread notifications</span>
          </span>
        )}
      </Button>

      {isOpen && (
        <div
          className="absolute right-0 top-full mt-2 w-88 sm:w-96 rounded-xl border border-border bg-card shadow-2xl z-[60] overflow-hidden focus:outline-none"
          role="dialog"
          aria-label="Notification Center"
          tabIndex={-1}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/40">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-foreground">Notifications</h2>
              {unreadCount > 0 && (
                <span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                  {unreadCount} unread
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => setUnreadOnly((v) => !v)}
                aria-pressed={unreadOnly}
              >
                {unreadOnly ? 'Show All' : 'Unread Only'}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                onClick={handleMarkAllRead}
                disabled={markAll.isPending || unreadCount === 0}
                aria-label="Mark all notifications as read"
                title="Mark all as read"
              >
                {markAll.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </Button>
            </div>
          </div>

          {/* Category Filter Tabs */}
          <div className="flex items-center gap-1 px-3 py-2 border-b border-border bg-muted/20 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'operational', label: 'Operations' },
                { id: 'billing', label: 'Billing' },
                { id: 'security', label: 'Security' },
                { id: 'system', label: 'System' },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={cn(
                  'px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors',
                  selectedCategory === cat.id
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                )}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Body */}
          <div className="max-h-96 overflow-y-auto divide-y divide-border">
            {isLoading && (
              <div
                className="flex flex-col items-center justify-center gap-2 py-10 text-sm text-muted-foreground"
                role="status"
              >
                <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
                <span>Loading notifications...</span>
              </div>
            )}

            {error && (
              <div className="flex flex-col items-center justify-center py-8 px-4 text-center" role="alert">
                <AlertCircle className="h-6 w-6 text-destructive mb-2" aria-hidden="true" />
                <p className="text-sm font-medium text-destructive">Failed to load notifications</p>
                <p className="text-xs text-muted-foreground mt-1 mb-3">
                  {error instanceof Error ? error.message : 'Unable to connect to notification service.'}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => refetch()}
                  className="gap-1.5 text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry
                </Button>
              </div>
            )}

            {!isLoading && !error && visibleNotifications.length === 0 && (
              <div className="flex flex-col items-center justify-center py-10 px-4 text-center">
                <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center mb-2">
                  <Inbox className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                </div>
                <p className="text-sm font-medium text-foreground">
                  {unreadOnly ? 'No unread notifications' : 'All caught up'}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {unreadOnly
                    ? 'You have read all your notifications.'
                    : 'No notifications found for this selection.'}
                </p>
              </div>
            )}

            {!isLoading && !error && visibleNotifications.length > 0 && (
              <ul className="divide-y divide-border" role="list" aria-label="Notifications list">
                {visibleNotifications.map((notification) => {
                  const typeMeta = getNotificationTypeMeta(notification.notification_type);
                  const IconComponent = typeMeta.icon;
                  const isNavigating = navigatingId === notification.id;
                  const action = getNotificationAction(notification);

                  return (
                    <li key={notification.id}>
                      <button
                        type="button"
                        onClick={() => handleNotificationClick(notification)}
                        disabled={isNavigating}
                        className={cn(
                          'group flex w-full items-start gap-3 p-3.5 text-left transition-colors',
                          'hover:bg-accent/60 focus-visible:outline-none focus-visible:bg-accent',
                          !notification.is_read ? 'bg-primary/[0.04]' : 'bg-card'
                        )}
                        aria-label={`${notification.title}, ${typeMeta.label}, ${
                          notification.is_read ? 'read' : 'unread'
                        }`}
                      >
                        {/* Unread Indicator & Type Icon */}
                        <div className="relative mt-0.5 shrink-0">
                          <div
                            className={cn(
                              'h-8 w-8 rounded-lg flex items-center justify-center border',
                              typeMeta.badgeClass
                            )}
                          >
                            <IconComponent className="h-4 w-4" aria-hidden="true" />
                          </div>
                          {!notification.is_read && (
                            <span
                              className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-card"
                              title="Unread notification"
                              aria-hidden="true"
                            />
                          )}
                        </div>

                        {/* Notification Details */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1 mb-0.5">
                            <span className="text-xs font-medium text-muted-foreground">
                              {typeMeta.label}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {notification.severity && (
                                <span
                                  className={cn(
                                    'px-1.5 py-0.2 rounded text-[10px] font-semibold uppercase tracking-wider',
                                    getSeverityBadge(notification.severity)
                                  )}
                                >
                                  {notification.severity}
                                </span>
                              )}
                              <span className="text-[11px] text-muted-foreground">
                                {formatRelativeTime(notification.created_at)}
                              </span>
                            </div>
                          </div>

                          <p
                            className={cn(
                              'text-sm leading-snug',
                              !notification.is_read
                                ? 'font-semibold text-foreground'
                                : 'font-normal text-muted-foreground'
                            )}
                          >
                            {notification.title}
                          </p>

                          {notification.message && (
                            <p className="text-xs text-muted-foreground line-clamp-2 mt-1">
                              {notification.message}
                            </p>
                          )}

                          <div className="flex items-center justify-between mt-2 pt-1 border-t border-border/40">
                            <span className="inline-flex items-center gap-1 text-xs text-primary font-medium group-hover:underline">
                              {isNavigating ? (
                                <>
                                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                                  Opening...
                                </>
                              ) : (
                                <>
                                  <span>{action.label}</span>
                                  {action.url && <ExternalLink className="h-3 w-3" aria-hidden="true" />}
                                </>
                              )}
                            </span>

                            {!notification.is_read && (
                              <span
                                role="button"
                                tabIndex={0}
                                onClick={(e) => handleMarkRead(notification.id, e)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    handleMarkRead(notification.id);
                                  }
                                }}
                                className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer underline-offset-2 hover:underline"
                                title="Mark as read"
                              >
                                Mark as read
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Footer - Navigate to Full Page */}
          <div className="p-2.5 border-t border-border bg-muted/30 text-center">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                navigate('/app/notifications');
              }}
              className="inline-flex items-center justify-center gap-1.5 w-full py-1.5 px-3 text-xs font-semibold text-primary hover:text-primary/90 transition-colors rounded-lg hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span>View all in Notification Center</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
