/**
 * NotificationsPage component for PulseDesk.
 *
 * Dedicated full-screen Notification Center providing:
 * - Unread count with live polling and real-time updates
 * - Category tabs: All, Operations, Billing, Security, System
 * - Real-time search across titles and messages
 * - Filter by read status (All, Unread only, Read only) and severity (Critical, Warning, Info)
 * - Deep navigation to related resources (Incidents, Subscriptions, Members, Settings)
 * - Single item actions (Mark Read/Unread, Delete) and bulk actions (Mark All Read)
 * - Tenant isolation: scoped to active organization while showing global account alerts
 * - Polished glassmorphic aesthetics with responsive layout
 */

import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  Check,
  RotateCcw,
  Trash2,
  ExternalLink,
  Search,
  Filter,
  X,
  Loader2,
  RefreshCw,
  Inbox,
  AlertCircle,
  Building2,
  SlidersHorizontal,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { NotificationPreferencesCard } from '../../features/notifications/components/NotificationPreferencesCard';
import {
  useNotifications,
  useUnreadNotificationCount,
  useMarkNotificationRead,
  useMarkAllNotificationsRead,
  useDeleteNotification,
} from '../../features/notifications';
import { useCurrentOrganization } from '../../features/organizations/context/organizationContextDef';
import {
  getNotificationTypeMeta,
  getSeverityBadge,
  getNotificationAction,
} from '../../components/navigation/NotificationBell';
import type {
  NotificationItem,
  NotificationCategory,
  NotificationSeverity,
} from '../../features/notifications/types/notification.types';
import { cn } from '../../utils/cn';

function formatFullDate(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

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

export function NotificationsPage() {
  const navigate = useNavigate();
  const currentOrg = useCurrentOrganization();
  const currentOrgId = currentOrg?.id ?? null;

  // Local filter states
  const [selectedCategory, setSelectedCategory] = useState<NotificationCategory | 'all'>('all');
  const [readFilter, setReadFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [severityFilter, setSeverityFilter] = useState<NotificationSeverity | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showPreferences, setShowPreferences] = useState(false);

  // Fetch notifications using TanStack Query
  const {
    data: notifications = [],
    isLoading,
    error,
    refetch,
    isFetching,
  } = useNotifications({
    category: selectedCategory !== 'all' ? selectedCategory : undefined,
    unread_only: readFilter === 'unread',
    search: searchQuery.trim() || undefined,
    severity: severityFilter !== 'all' ? severityFilter : undefined,
  });

  const { data: unreadData } = useUnreadNotificationCount();
  const unreadCount = unreadData?.unread_count ?? 0;

  // Mutations
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  const deleteNotif = useDeleteNotification();

  // Tenant Isolation and Client-Side Fallback Filtering
  const filteredNotifications = useMemo(() => {
    return notifications.filter((item) => {
      // 1. Tenant Isolation: If scoped to an org, only allow this org or global notifications
      if (currentOrgId && item.organization && item.organization !== currentOrgId) {
        return false;
      }

      // 2. Read status client filter if read only
      if (readFilter === 'read' && !item.is_read) {
        return false;
      }
      if (readFilter === 'unread' && item.is_read) {
        return false;
      }

      // 3. Category client filter
      if (selectedCategory !== 'all') {
        const meta = getNotificationTypeMeta(item.notification_type);
        if (meta.category !== selectedCategory) {
          return false;
        }
      }

      // 4. Severity client filter
      if (severityFilter !== 'all' && item.severity !== severityFilter) {
        return false;
      }

      // 5. Search query match
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = item.title.toLowerCase().includes(q);
        const matchesMessage = item.message?.toLowerCase().includes(q) ?? false;
        if (!matchesTitle && !matchesMessage) {
          return false;
        }
      }

      return true;
    });
  }, [notifications, currentOrgId, readFilter, selectedCategory, severityFilter, searchQuery]);

  const handleNotificationClick = (notification: NotificationItem) => {
    if (!notification.is_read) {
      markRead.mutate({ id: notification.id, read: true });
    }
    const action = getNotificationAction(notification);
    if (action.url) {
      navigate(action.url);
    }
  };

  const handleToggleRead = (notification: NotificationItem, e: React.MouseEvent) => {
    e.stopPropagation();
    markRead.mutate({ id: notification.id, read: !notification.is_read });
  };

  const handleDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    deleteNotif.mutate(id);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Top Header Card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-card/60 backdrop-blur-md border border-border/80 rounded-2xl p-6 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shadow-xs">
              <Bell className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Notification Center</h1>
                {unreadCount > 0 && (
                  <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                    {unreadCount} unread
                  </span>
                )}
              </div>
              <p className="text-sm text-muted-foreground">
                Track incident alerts, billing updates, invitations, and system broadcasts across PulseDesk.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="gap-1.5"
            aria-label="Refresh notifications"
          >
            <RefreshCw className={cn('h-4 w-4', isFetching && 'animate-spin')} aria-hidden="true" />
            <span>Refresh</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowPreferences((v) => !v)}
            className="gap-1.5"
            aria-label="Toggle notification preferences"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>Preferences</span>
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={() => markAll.mutate()}
            disabled={markAll.isPending || unreadCount === 0}
            className="gap-1.5"
            aria-label="Mark all as read"
          >
            {markAll.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Mark all as read</span>
          </Button>
        </div>
      </div>

      {/* Notification Preferences Section (Collapsible) */}
      {showPreferences && (
        <div className="animate-in fade-in duration-200">
          <NotificationPreferencesCard />
        </div>
      )}

      {/* Filter and Navigation Card */}
      <Card className="p-4 space-y-4 border-border/80 bg-card/40 backdrop-blur-sm">
        {/* Category Tabs */}
        <div className="flex items-center gap-1.5 border-b border-border/60 pb-3 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'all', label: 'All Notifications' },
              { id: 'operational', label: 'Operations & Incidents' },
              { id: 'billing', label: 'Billing & Plans' },
              { id: 'security', label: 'Security & Access' },
              { id: 'system', label: 'System & Platform' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedCategory(tab.id)}
              className={cn(
                'px-3.5 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition-all duration-150',
                selectedCategory === tab.id
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Filter Controls Row */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notifications by title or message..."
              className="w-full pl-9 pr-8 py-2 text-sm bg-background border border-border rounded-lg placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Quick Dropdown Selectors */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground shrink-0">
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Filters:</span>
            </div>

            {/* Read Status Selector */}
            <select
              value={readFilter}
              onChange={(e) => setReadFilter(e.target.value as 'all' | 'unread' | 'read')}
              className="text-xs bg-background border border-border rounded-lg px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              aria-label="Filter by read status"
            >
              <option value="all">Status: All</option>
              <option value="unread">Status: Unread only</option>
              <option value="read">Status: Read only</option>
            </select>

            {/* Severity Selector */}
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as NotificationSeverity | 'all')}
              className="text-xs bg-background border border-border rounded-lg px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              aria-label="Filter by severity"
            >
              <option value="all">Severity: All</option>
              <option value="CRITICAL">Severity: Critical</option>
              <option value="WARNING">Severity: Warning</option>
              <option value="INFO">Severity: Info</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Notifications List Body */}
      <div className="space-y-3">
        {isLoading && (
          <div className="flex flex-col items-center justify-center py-16 text-center space-y-3" role="status">
            <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">Loading notifications...</p>
            <p className="text-xs text-muted-foreground">Connecting to the notification engine</p>
          </div>
        )}

        {error && (
          <div className="flex flex-col items-center justify-center py-12 px-4 text-center bg-destructive/5 border border-destructive/20 rounded-xl" role="alert">
            <AlertCircle className="h-8 w-8 text-destructive mb-3" aria-hidden="true" />
            <p className="text-base font-semibold text-destructive">Failed to load notifications</p>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm mb-4">
              {error instanceof Error ? error.message : 'An error occurred while fetching your notifications.'}
            </p>
            <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Try again
            </Button>
          </div>
        )}

        {!isLoading && !error && filteredNotifications.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 px-4 text-center bg-card/40 border border-border/80 rounded-2xl">
            <div className="h-12 w-12 rounded-2xl bg-muted/80 flex items-center justify-center mb-3">
              <Inbox className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
            </div>
            <h3 className="text-base font-semibold text-foreground">
              {searchQuery
                ? 'No matching notifications found'
                : readFilter === 'unread'
                ? 'No unread notifications'
                : 'All caught up!'}
            </h3>
            <p className="text-xs text-muted-foreground max-w-md mt-1 mb-4">
              {searchQuery
                ? `No notifications found matching "${searchQuery}". Try adjusting your search query or filters.`
                : readFilter === 'unread'
                ? 'You have read all notifications in this category.'
                : 'There are no active notifications to show right now. When system events or incident alerts occur, they will appear here in real time.'}
            </p>
            {(searchQuery || selectedCategory !== 'all' || readFilter !== 'all' || severityFilter !== 'all') && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSelectedCategory('all');
                  setReadFilter('all');
                  setSeverityFilter('all');
                  setSearchQuery('');
                }}
              >
                Reset all filters
              </Button>
            )}
          </div>
        )}

        {!isLoading && !error && filteredNotifications.length > 0 && (
          <div className="space-y-2.5" role="list" aria-label="Notifications list">
            {filteredNotifications.map((notification) => {
              const typeMeta = getNotificationTypeMeta(notification.notification_type);
              const IconComponent = typeMeta.icon;
              const action = getNotificationAction(notification);

              return (
                <div
                  key={notification.id}
                  onClick={() => handleNotificationClick(notification)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleNotificationClick(notification);
                  }}
                  className={cn(
                    'group relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-xl border transition-all duration-150 cursor-pointer text-left',
                    !notification.is_read
                      ? 'bg-card border-primary/30 shadow-xs hover:border-primary/50 hover:shadow-sm'
                      : 'bg-card/40 border-border/70 hover:bg-card/70 hover:border-border'
                  )}
                >
                  {/* Left: Icon, Details, and Context */}
                  <div className="flex items-start gap-3.5 flex-1 min-w-0">
                    {/* Icon container with unread dot */}
                    <div className="relative shrink-0 mt-0.5">
                      <div
                        className={cn(
                          'h-10 w-10 rounded-xl flex items-center justify-center border shadow-2xs',
                          typeMeta.badgeClass
                        )}
                      >
                        <IconComponent className="h-5 w-5" aria-hidden="true" />
                      </div>
                      {!notification.is_read && (
                        <span
                          className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-primary ring-2 ring-card shadow-xs"
                          title="Unread notification"
                          aria-hidden="true"
                        />
                      )}
                    </div>

                    {/* Content */}
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                          {typeMeta.label}
                        </span>

                        {notification.severity && (
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider',
                              getSeverityBadge(notification.severity)
                            )}
                          >
                            {notification.severity}
                          </span>
                        )}

                        {notification.organization_name && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground bg-muted/60 px-2 py-0.5 rounded">
                            <Building2 className="h-3 w-3" aria-hidden="true" />
                            {notification.organization_name}
                          </span>
                        )}

                        <span className="text-xs text-muted-foreground">
                          • {formatRelativeTime(notification.created_at)}
                        </span>
                      </div>

                      <h2
                        className={cn(
                          'text-sm leading-snug',
                          !notification.is_read
                            ? 'font-semibold text-foreground'
                            : 'font-medium text-foreground/80'
                        )}
                      >
                        {notification.title}
                      </h2>

                      {notification.message && (
                        <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                          {notification.message}
                        </p>
                      )}

                      <div className="text-[11px] text-muted-foreground/70 pt-0.5">
                        {formatFullDate(notification.created_at)}
                        {notification.read_at && ` • Read ${formatRelativeTime(notification.read_at)}`}
                      </div>
                    </div>
                  </div>

                  {/* Right Actions */}
                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center pt-2 sm:pt-0 border-t sm:border-t-0 border-border/40 w-full sm:w-auto justify-between sm:justify-end">
                    {action.url && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary group-hover:underline">
                        <span>{action.label}</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    )}

                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => handleToggleRead(notification, e)}
                        className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                        title={notification.is_read ? 'Mark as unread' : 'Mark as read'}
                        aria-label={notification.is_read ? 'Mark as unread' : 'Mark as read'}
                      >
                        {notification.is_read ? (
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Check className="h-4 w-4" aria-hidden="true" />
                        )}
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => handleDelete(notification.id, e)}
                        disabled={deleteNotif.isPending}
                        className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive transition-colors"
                        title="Delete notification"
                        aria-label="Delete notification"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
