/**
 * PlatformNotificationsPage component.
 *
 * Platform administration dashboard for Communications & Delivery Management (Phase 05D):
 * - Real-time delivery monitoring and metrics across all organizations
 * - Manual retry pipeline for failed notification deliveries
 * - Interactive template catalog with live subject and HTML/text previews
 * - Test notification dispatch to verify SMTP and WebSocket channels
 * - Platform-wide and tenant-scoped system announcements and broadcasts
 */

import { useState } from 'react';
import {
  Bell,
  Mail,
  CheckCircle2,
  XCircle,
  Clock,
  RotateCw,
  Search,
  Send,
  Eye,
  Megaphone,
  Layers,
  Activity,
  Loader2,
  RefreshCw,
  Check,
  X,
  AlertCircle,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { PlatformHeader } from '../../features/platform/components/PlatformHeader';
import {
  usePlatformDeliveries,
  usePlatformDeliveryMetrics,
  useRetryDelivery,
  usePlatformTemplates,
  usePreviewTemplate,
  useTestSendTemplate,
  useBroadcastNotification,
} from '../../features/notifications/hooks/useNotifications';
import type {
  NotificationTemplate,
  TemplatePreviewResponse,
} from '../../features/notifications/types/notification.types';
import { cn } from '../../utils/cn';

function formatFullDate(iso: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function PlatformNotificationsPage() {
  const [activeTab, setActiveTab] = useState<'deliveries' | 'templates' | 'broadcast'>('deliveries');

  // Filters for deliveries
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [channelFilter, setChannelFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  // Queries
  const {
    data: metrics,
    isLoading: isMetricsLoading,
    refetch: refetchMetrics,
  } = usePlatformDeliveryMetrics();

  const {
    data: deliveriesData,
    isLoading: isDeliveriesLoading,
    isFetching: isDeliveriesFetching,
    refetch: refetchDeliveries,
  } = usePlatformDeliveries({
    status: statusFilter !== 'all' ? statusFilter : undefined,
    channel: channelFilter !== 'all' ? channelFilter : undefined,
    search: searchQuery.trim() || undefined,
    page,
  });

  const { data: templates = [], isLoading: isTemplatesLoading } = usePlatformTemplates();

  // Mutations
  const retryMutation = useRetryDelivery();
  const previewMutation = usePreviewTemplate();
  const testSendMutation = useTestSendTemplate();
  const broadcastMutation = useBroadcastNotification();

  // Modal / Preview states
  const [previewTemplate, setPreviewTemplate] = useState<NotificationTemplate | null>(null);
  const [previewResult, setPreviewResult] = useState<TemplatePreviewResponse | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [testSendSuccess, setTestSendSuccess] = useState<string | null>(null);
  const [testSendError, setTestSendError] = useState<string | null>(null);
  const [testSendEmail, setTestSendEmail] = useState('');

  // Broadcast state
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastSeverity, setBroadcastSeverity] = useState<'INFO' | 'WARNING' | 'CRITICAL'>('INFO');
  const [broadcastSendEmail, setBroadcastSendEmail] = useState(false);
  const [broadcastSuccess, setBroadcastSuccess] = useState<string | null>(null);

  const deliveries = deliveriesData?.results ?? [];
  const totalDeliveriesCount = deliveriesData?.count ?? 0;

  const handleRetrySingle = (deliveryId: string) => {
    retryMutation.mutate(deliveryId);
  };

  const handleRetryAll = () => {
    retryMutation.mutate(undefined);
  };

  const handleOpenPreview = async (template: NotificationTemplate) => {
    setPreviewTemplate(template);
    setPreviewResult(null);
    setPreviewError(null);
    setTestSendSuccess(null);
    setTestSendError(null);
    try {
      const res = await previewMutation.mutateAsync({
        notificationType: template.notification_type,
        customContext: template.sample_context,
      });
      setPreviewResult(res);
    } catch (err: unknown) {
      console.error('Failed to preview template:', err);
      const errMsg = err instanceof Error ? err.message : 'Failed to render template preview.';
      setPreviewError(errMsg);
    }
  };

  const handleSendTest = async (template: NotificationTemplate) => {
    setTestSendSuccess(null);
    setTestSendError(null);
    try {
      const res = await testSendMutation.mutateAsync({
        notificationType: template.notification_type,
        targetEmail: testSendEmail.trim() || undefined,
      });
      const typedRes = res as { message: string; email_status?: string; email_error?: string };
      if (typedRes.email_status === 'FAILED') {
        setTestSendError(typedRes.message || typedRes.email_error || 'Email delivery failed.');
      } else {
        setTestSendSuccess(typedRes.message);
        setTimeout(() => setTestSendSuccess(null), 6000);
      }
    } catch (err: unknown) {
      console.error('Failed to send test:', err);
      const errMsg = err instanceof Error ? err.message : 'Failed to send test notification.';
      setTestSendError(errMsg);
    }
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastTitle.trim() || !broadcastMessage.trim()) return;

    try {
      const res = await broadcastMutation.mutateAsync({
        title: broadcastTitle.trim(),
        message: broadcastMessage.trim(),
        severity: broadcastSeverity,
        send_email: broadcastSendEmail,
      });
      setBroadcastSuccess(res.message);
      setBroadcastTitle('');
      setBroadcastMessage('');
      setTimeout(() => setBroadcastSuccess(null), 6000);
    } catch (err) {
      console.error('Broadcast failed:', err);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <PlatformHeader />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Page Title & Refresh */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                <Bell className="h-5 w-5" aria-hidden="true" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Communications & Delivery Hub
              </h1>
              <Badge variant="secondary" className="bg-primary/10 text-primary border-primary/20">
                Platform Admin
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              Monitor multi-tenant delivery pipelines, audit channel status, preview email templates, and broadcast announcements.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                refetchMetrics();
                refetchDeliveries();
              }}
              disabled={isDeliveriesFetching}
              className="gap-1.5"
            >
              <RefreshCw
                className={cn('h-4 w-4', isDeliveriesFetching && 'animate-spin')}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </Button>
          </div>
        </div>

        {/* Delivery Analytics Overview */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="p-4 bg-card/60 border-border/80 space-y-1">
            <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
              <span>Total Deliveries</span>
              <Activity className="h-4 w-4 text-primary" aria-hidden="true" />
            </div>
            <div className="text-2xl font-bold text-foreground">
              {isMetricsLoading ? '—' : metrics?.total_deliveries.toLocaleString()}
            </div>
            <div className="text-[11px] text-muted-foreground">
              {metrics ? `${metrics.email_total} Email • ${metrics.in_app_total} In-App` : 'Loading...'}
            </div>
          </Card>

          <Card className="p-4 bg-card/60 border-border/80 space-y-1">
            <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
              <span>Success Rate</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
            </div>
            <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {isMetricsLoading ? '—' : `${metrics?.success_rate_percent}%`}
            </div>
            <div className="text-[11px] text-muted-foreground">
              {metrics ? `${metrics.sent_count} successful deliveries` : 'Loading...'}
            </div>
          </Card>

          <Card className="p-4 bg-card/60 border-border/80 space-y-1">
            <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
              <span>Failed Deliveries</span>
              <XCircle className="h-4 w-4 text-rose-500" aria-hidden="true" />
            </div>
            <div className="text-2xl font-bold text-rose-600 dark:text-rose-400">
              {isMetricsLoading ? '—' : metrics?.failed_count.toLocaleString()}
            </div>
            <div className="text-[11px] text-muted-foreground">
              {metrics ? `${metrics.email_failed} Email • ${metrics.in_app_failed} In-App` : 'Loading...'}
            </div>
          </Card>

          <Card className="p-4 bg-card/60 border-border/80 space-y-1">
            <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
              <span>Pending Pipeline</span>
              <Clock className="h-4 w-4 text-amber-500" aria-hidden="true" />
            </div>
            <div className="text-2xl font-bold text-amber-600 dark:text-amber-400">
              {isMetricsLoading ? '—' : metrics?.pending_count.toLocaleString()}
            </div>
            <div className="text-[11px] text-muted-foreground">Queued in background workers</div>
          </Card>
        </div>

        {/* Tab Controls */}
        <div className="flex items-center gap-2 border-b border-border">
          <button
            type="button"
            onClick={() => setActiveTab('deliveries')}
            className={cn(
              'flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition-colors -mb-px',
              activeTab === 'deliveries'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            <Activity className="h-4 w-4" aria-hidden="true" />
            <span>Delivery Monitoring</span>
            {metrics && metrics.failed_count > 0 && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 border border-rose-200 dark:border-rose-900">
                {metrics.failed_count} failed
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('templates')}
            className={cn(
              'flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition-colors -mb-px',
              activeTab === 'templates'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            <Layers className="h-4 w-4" aria-hidden="true" />
            <span>Templates & Previews</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('broadcast')}
            className={cn(
              'flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition-colors -mb-px',
              activeTab === 'broadcast'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            <Megaphone className="h-4 w-4" aria-hidden="true" />
            <span>System Broadcast</span>
          </button>
        </div>

        {/* Tab 1: Delivery Monitoring */}
        {activeTab === 'deliveries' && (
          <div className="space-y-4">
            {/* Filter Bar */}
            <Card className="p-4 bg-card/40 border-border/80 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex flex-1 items-center gap-2">
                <div className="relative flex-1 max-w-sm">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by title or recipient email..."
                    className="w-full pl-9 pr-3 py-1.5 text-xs bg-background border border-border rounded-lg placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="text-xs bg-background border border-border rounded-lg px-2.5 py-1.5 text-foreground"
                >
                  <option value="all">All Statuses</option>
                  <option value="SENT">Sent</option>
                  <option value="FAILED">Failed</option>
                  <option value="PENDING">Pending</option>
                </select>

                <select
                  value={channelFilter}
                  onChange={(e) => setChannelFilter(e.target.value)}
                  className="text-xs bg-background border border-border rounded-lg px-2.5 py-1.5 text-foreground"
                >
                  <option value="all">All Channels</option>
                  <option value="EMAIL">Email</option>
                  <option value="IN_APP">In-App</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleRetryAll}
                  disabled={retryMutation.isPending || (metrics && metrics.failed_count === 0)}
                  className="gap-1.5 text-xs text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-900 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                >
                  <RotateCw className={cn('h-3.5 w-3.5', retryMutation.isPending && 'animate-spin')} aria-hidden="true" />
                  <span>Retry All Failed</span>
                </Button>
              </div>
            </Card>

            {/* Deliveries Table */}
            <Card className="overflow-hidden border-border/80 bg-card/60 backdrop-blur-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 border-b border-border uppercase text-[11px] font-semibold text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">Notification / Type</th>
                      <th className="px-4 py-3">Recipient</th>
                      <th className="px-4 py-3">Organization</th>
                      <th className="px-4 py-3">Channel</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Delivered At</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {isDeliveriesLoading ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-muted-foreground">
                          <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2 text-primary" aria-hidden="true" />
                          <span>Loading delivery records...</span>
                        </td>
                      </tr>
                    ) : deliveries.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-muted-foreground">
                          No delivery records found matching current criteria.
                        </td>
                      </tr>
                    ) : (
                      deliveries.map((item) => (
                        <tr key={item.id} className="hover:bg-muted/30 transition-colors">
                          <td className="px-4 py-3 font-medium max-w-xs">
                            <div className="truncate text-foreground font-semibold">
                              {item.notification_title}
                            </div>
                            <div className="text-[10px] text-muted-foreground uppercase font-mono tracking-wider">
                              {item.notification_type}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-foreground">
                            {item.recipient_email}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {item.organization_name}
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center gap-1 font-semibold text-[11px]">
                              {item.channel === 'EMAIL' ? (
                                <Mail className="h-3.5 w-3.5 text-blue-500" aria-hidden="true" />
                              ) : (
                                <Bell className="h-3.5 w-3.5 text-purple-500" aria-hidden="true" />
                              )}
                              <span>{item.channel}</span>
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider',
                                item.status === 'SENT' && 'bg-emerald-500/10 text-emerald-600 border border-emerald-200 dark:border-emerald-900',
                                item.status === 'FAILED' && 'bg-rose-500/10 text-rose-600 border border-rose-200 dark:border-rose-900',
                                item.status === 'PENDING' && 'bg-amber-500/10 text-amber-600 border border-amber-200 dark:border-amber-900'
                              )}
                            >
                              {item.status === 'SENT' && <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
                              {item.status === 'FAILED' && <XCircle className="h-3 w-3" aria-hidden="true" />}
                              {item.status === 'PENDING' && <Clock className="h-3 w-3" aria-hidden="true" />}
                              <span>{item.status}</span>
                            </span>
                            {item.error_message && (
                              <p className="text-[10px] text-rose-500 truncate max-w-xs mt-0.5" title={item.error_message}>
                                {item.error_message}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground font-mono text-[11px]">
                            {formatFullDate(item.delivered_at || item.created_at)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {item.status === 'FAILED' && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleRetrySingle(item.id)}
                                disabled={retryMutation.isPending}
                                className="h-7 px-2 text-[11px] gap-1 text-primary"
                                title="Retry delivery"
                              >
                                <RotateCw className="h-3 w-3" aria-hidden="true" />
                                <span>Retry</span>
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Table Footer */}
              <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-muted/20 text-xs text-muted-foreground">
                <span>Showing {deliveries.length} of {totalDeliveriesCount} deliveries</span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-7 px-2.5 text-xs"
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={deliveries.length < 20}
                    onClick={() => setPage((p) => p + 1)}
                    className="h-7 px-2.5 text-xs"
                  >
                    Next
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* Tab 2: Templates & Previews */}
        {activeTab === 'templates' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {isTemplatesLoading ? (
                <div className="col-span-full py-12 text-center text-muted-foreground">
                  <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2 text-primary" aria-hidden="true" />
                  <span>Loading templates catalogue...</span>
                </div>
              ) : (
                templates.map((tpl) => (
                  <Card
                    key={tpl.notification_type}
                    className="p-5 bg-card/60 border-border/80 hover:border-primary/40 transition-colors space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono uppercase font-bold text-primary px-2 py-0.5 rounded bg-primary/10">
                          {tpl.category}
                        </span>
                        <div className="flex items-center gap-1 text-muted-foreground">
                          {tpl.supported_channels.includes('EMAIL') && (
                            <span title="Email supported">
                              <Mail className="h-3.5 w-3.5 text-blue-500" aria-hidden="true" />
                            </span>
                          )}
                          {tpl.supported_channels.includes('IN_APP') && (
                            <span title="In-App supported">
                              <Bell className="h-3.5 w-3.5 text-purple-500" aria-hidden="true" />
                            </span>
                          )}
                        </div>
                      </div>

                      <h3 className="text-base font-bold text-foreground">{tpl.name}</h3>
                      <p className="text-xs text-muted-foreground line-clamp-2">
                        {tpl.description}
                      </p>

                      <div className="pt-2 border-t border-border/60">
                        <div className="text-[11px] text-muted-foreground font-mono truncate">
                          <span className="font-semibold text-foreground/70">Subject: </span>
                          {tpl.subject_template}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 flex items-center justify-between gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleOpenPreview(tpl)}
                        className="w-full gap-1.5 text-xs"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Preview & Test</span>
                      </Button>
                    </div>
                  </Card>
                ))
              )}
            </div>

            {/* Template Preview Drawer / Modal */}
            {previewTemplate && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in"
                role="dialog"
                aria-modal="true"
                aria-label={`Preview ${previewTemplate.name}`}
              >
                <div className="bg-card border border-border rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
                  {/* Modal Header */}
                  <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/30">
                    <div className="flex items-center gap-2">
                      <Eye className="h-5 w-5 text-primary" aria-hidden="true" />
                      <div>
                        <h3 className="text-base font-bold text-foreground">
                          Preview: {previewTemplate.name}
                        </h3>
                        <p className="text-xs text-muted-foreground font-mono">
                          {previewTemplate.notification_type}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewTemplate(null)}
                      className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
                      aria-label="Close preview"
                    >
                      <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Modal Content */}
                  <div className="p-6 overflow-y-auto space-y-4 flex-1">
                    {previewMutation.isPending ? (
                      <div className="py-16 text-center text-muted-foreground">
                        <Loader2 className="h-8 w-8 animate-spin mx-auto mb-2 text-primary" aria-hidden="true" />
                        <span>Rendering live template preview...</span>
                      </div>
                    ) : previewResult ? (
                      <div className="space-y-4">
                        <div className="p-3 rounded-lg bg-muted/40 border border-border font-mono text-xs space-y-1">
                          <div>
                            <span className="font-semibold text-foreground">Subject: </span>
                            <span className="text-primary font-bold">{previewResult.subject}</span>
                          </div>
                        </div>

                        {/* HTML Preview Frame */}
                        <div className="border border-border rounded-xl overflow-hidden bg-white text-black p-4">
                          <div
                            dangerouslySetInnerHTML={{ __html: previewResult.html_content }}
                            className="max-w-none text-sm"
                          />
                        </div>
                      </div>
                    ) : previewError ? (
                      <div className="p-4 rounded-xl border border-destructive/20 bg-destructive/5 text-destructive text-sm flex items-start gap-2">
                        <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-semibold">Unable to load preview</p>
                          <p className="text-xs mt-1 text-muted-foreground">{previewError}</p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">No preview data rendered.</p>
                    )}

                    {/* Test Send Controls */}
                    <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 space-y-3">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                        Send Test Delivery
                      </h4>
                      <p className="text-xs text-muted-foreground">
                        Trigger a real test delivery to verify email and in-app pipelines. For Resend sandbox, enter verified email <code className="text-primary font-mono text-[11px]">alemugetu78@gmail.com</code>.
                      </p>

                      <div className="flex items-center gap-2">
                        <input
                          type="email"
                          value={testSendEmail}
                          onChange={(e) => setTestSendEmail(e.target.value)}
                          placeholder="Target email (e.g. alemugetu78@gmail.com)..."
                          className="flex-1 px-3 py-1.5 text-xs bg-background border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                        />
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleSendTest(previewTemplate)}
                          disabled={testSendMutation.isPending}
                          className="gap-1.5 text-xs"
                        >
                          {testSendMutation.isPending ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Send className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>Send Test</span>
                        </Button>
                      </div>

                      {testSendSuccess && (
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                          <Check className="h-4 w-4" aria-hidden="true" />
                          <span>{testSendSuccess}</span>
                        </div>
                      )}

                      {testSendError && (
                        <div className="flex items-start gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 p-2.5 rounded-lg border border-rose-200 dark:border-rose-800">
                          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{testSendError}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: System Broadcast */}
        {activeTab === 'broadcast' && (
          <div className="max-w-2xl mx-auto space-y-6">
            <Card className="p-6 bg-card/60 border-border/80 backdrop-blur-md space-y-6">
              <div className="flex items-center gap-3 border-b border-border/60 pb-4">
                <div className="h-10 w-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                  <Megaphone className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-foreground">Compose System Broadcast</h2>
                  <p className="text-xs text-muted-foreground">
                    Send an urgent platform-wide notification or announcement to all active users.
                  </p>
                </div>
              </div>

              {broadcastSuccess && (
                <div className="p-3.5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{broadcastSuccess}</span>
                </div>
              )}

              <form onSubmit={handleBroadcast} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="broadcast-title" className="text-xs font-bold text-foreground">
                    Announcement Title
                  </label>
                  <input
                    id="broadcast-title"
                    type="text"
                    required
                    value={broadcastTitle}
                    onChange={(e) => setBroadcastTitle(e.target.value)}
                    placeholder="e.g. Scheduled Maintenance Window — Oct 22"
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="broadcast-severity" className="text-xs font-bold text-foreground">
                    Severity Level
                  </label>
                  <select
                    id="broadcast-severity"
                    value={broadcastSeverity}
                    onChange={(e) => setBroadcastSeverity(e.target.value as 'INFO' | 'WARNING' | 'CRITICAL')}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value="INFO">Info (General Announcement)</option>
                    <option value="WARNING">Warning (Maintenance / Degradation)</option>
                    <option value="CRITICAL">Critical (Urgent Security / Action Required)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="broadcast-message" className="text-xs font-bold text-foreground">
                    Message Body
                  </label>
                  <textarea
                    id="broadcast-message"
                    required
                    rows={4}
                    value={broadcastMessage}
                    onChange={(e) => setBroadcastMessage(e.target.value)}
                    placeholder="Provide details regarding the platform update, expected duration, and impact..."
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <input
                    id="send-email"
                    type="checkbox"
                    checked={broadcastSendEmail}
                    onChange={(e) => setBroadcastSendEmail(e.target.checked)}
                    className="rounded border-border text-primary focus:ring-primary"
                  />
                  <label htmlFor="send-email" className="text-xs font-medium text-foreground cursor-pointer">
                    Also dispatch via email to all active users
                  </label>
                </div>

                <div className="pt-4 border-t border-border flex justify-end">
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={broadcastMutation.isPending || !broadcastTitle.trim() || !broadcastMessage.trim()}
                    className="gap-2"
                  >
                    {broadcastMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Send className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>Dispatch Broadcast</span>
                  </Button>
                </div>
              </form>
            </Card>
          </div>
        )}
      </main>
    </div>
  );
}
