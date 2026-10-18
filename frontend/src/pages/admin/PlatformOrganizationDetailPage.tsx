/**
 * PlatformOrganizationDetailPage - Phase 01B.
 *
 * Detailed organization view and lifecycle controls for platform staff.
 * Integrated with Light, Dark, and System theme system.
 */

import { useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Building2,
  Calendar,
  Clock,
  Flame,
  History,
  Mail,
  PauseCircle,
  PlayCircle,
  User,
  Users,
  CreditCard,
  Layers,
  ExternalLink,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { Loading } from '../../components/ui/Loading';
import { AssignPlanModal } from '../../features/platform/components/AssignPlanModal';
import { PlatformHeader } from '../../features/platform/components/PlatformHeader';
import { StatusTransitionModal } from '../../features/platform/components/StatusTransitionModal';
import {
  useArchiveOrganization,
  usePlatformOrganizationDetail,
  useReactivateOrganization,
  useSuspendOrganization,
  useUnarchiveOrganization,
} from '../../features/platform/hooks/usePlatformOrganizations';
import {
  useAssignOrganizationPlan,
  usePlatformOrganizationSubscription,
} from '../../features/platform/hooks/usePlatformPlans';
import type { OrganizationStatus } from '../../features/platform/types/platform';
import type { AssignPlanPayload } from '../../features/platform/types/subscriptions';
import { PlatformBillingLedgerCard } from '../../features/billing';

export function PlatformOrganizationDetailPage() {
  const { organizationId } = useParams<{ organizationId: string }>();

  const { data: org, isLoading, error } = usePlatformOrganizationDetail(
    organizationId || ''
  );

  const {
    data: subscription,
    isLoading: isSubLoading,
  } = usePlatformOrganizationSubscription(organizationId || '');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [actionType, setActionType] = useState<'suspend' | 'reactivate' | 'archive' | 'unarchive'>('suspend');

  const [isAssignPlanModalOpen, setIsAssignPlanModalOpen] = useState(false);

  const suspendMutation = useSuspendOrganization();
  const reactivateMutation = useReactivateOrganization();
  const archiveMutation = useArchiveOrganization();
  const unarchiveMutation = useUnarchiveOrganization();
  const assignPlanMutation = useAssignOrganizationPlan();

  const handleAssignPlan = async (payload: AssignPlanPayload) => {
    if (!org) return;
    await assignPlanMutation.mutateAsync({
      organizationId: org.id,
      payload,
    });
  };

  const handleOpenAction = (action: 'suspend' | 'reactivate' | 'archive' | 'unarchive') => {
    setActionType(action);
    setIsModalOpen(true);
  };

  const handleConfirmAction = async (reason: string) => {
    if (!org) return;
    if (actionType === 'suspend') {
      await suspendMutation.mutateAsync({ id: org.id, reason });
    } else if (actionType === 'reactivate') {
      await reactivateMutation.mutateAsync({ id: org.id, reason });
    } else if (actionType === 'archive') {
      await archiveMutation.mutateAsync({ id: org.id, reason });
    } else if (actionType === 'unarchive') {
      await unarchiveMutation.mutateAsync({ id: org.id, reason });
    }
  };

  const getStatusBadge = (status?: OrganizationStatus) => {
    switch (status) {
      case 'ACTIVE':
        return <Badge variant="success">Active</Badge>;
      case 'SUSPENDED':
        return <Badge variant="warning">Suspended</Badge>;
      case 'ARCHIVED':
        return <Badge variant="error">Archived</Badge>;
      default:
        return <Badge variant="secondary">{status || 'Unknown'}</Badge>;
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col">
        <PlatformHeader />
        <div className="flex-1 flex items-center justify-center">
          <Loading size="lg" />
        </div>
      </div>
    );
  }

  if (error || !org) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col">
        <PlatformHeader />
        <main className="max-w-4xl mx-auto px-4 py-16 text-center">
          <Building2 className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-bold text-foreground">Organization not found</h2>
          <p className="text-sm text-muted-foreground mt-2">
            The requested organization does not exist or you do not have permission to view it.
          </p>
          <Link
            to="/app/platform"
            className="inline-flex items-center space-x-2 mt-6 text-sm text-primary hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Organization Directory</span>
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <PlatformHeader />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Navigation Breadcrumb */}
        <div className="mb-6">
          <Link
            to="/app/platform"
            className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center space-x-1.5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Organizations Directory</span>
          </Link>
        </div>

        {/* Header with Title and Lifecycle Controls */}
        <div className="bg-card border border-border rounded-xl p-4 sm:p-6 mb-6 sm:mb-8 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center space-x-3 sm:space-x-4 min-w-0">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-muted border border-border flex items-center justify-center text-primary shadow-inner shrink-0">
                <Building2 className="w-6 h-6 sm:w-7 sm:h-7" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-bold text-foreground truncate">{org.name}</h1>
                  {getStatusBadge(org.status)}
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground mt-1 font-mono">
                  <span>slug: {org.slug}</span>
                  <span className="hidden xs:inline">•</span>
                  <span className="truncate max-w-[200px] sm:max-w-none" title={org.id}>id: {org.id}</span>
                </div>
              </div>
            </div>

            {/* Lifecycle Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
              {org.status === 'ACTIVE' && (
                <Button
                  onClick={() => handleOpenAction('suspend')}
                  className="bg-amber-600 hover:bg-amber-700 text-white text-xs px-3 sm:px-3.5 py-1.5 flex items-center space-x-1.5"
                >
                  <PauseCircle className="w-4 h-4" />
                  <span>Suspend Tenant</span>
                </Button>
              )}

              {org.status === 'SUSPENDED' && (
                <Button
                  onClick={() => handleOpenAction('reactivate')}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs px-3 sm:px-3.5 py-1.5 flex items-center space-x-1.5"
                >
                  <PlayCircle className="w-4 h-4" />
                  <span>Reactivate Tenant</span>
                </Button>
              )}

              {org.status !== 'ARCHIVED' && (
                <Button
                  variant="outline"
                  onClick={() => handleOpenAction('archive')}
                  className="border-border text-muted-foreground hover:text-rose-600 hover:border-rose-300 dark:hover:text-rose-400 dark:hover:border-rose-900/50 text-xs px-3 sm:px-3.5 py-1.5 flex items-center space-x-1.5"
                >
                  <Archive className="w-4 h-4" />
                  <span>Archive</span>
                </Button>
              )}

              {org.status === 'ARCHIVED' && (
                <Button
                  onClick={() => handleOpenAction('unarchive')}
                  className="bg-sky-600 hover:bg-sky-700 text-white text-xs px-3 sm:px-3.5 py-1.5 flex items-center space-x-1.5"
                >
                  <ArchiveRestore className="w-4 h-4" />
                  <span>Unarchive Tenant</span>
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Main Details Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
          {/* Column 1: Organization Overview */}
          <Card className="bg-card border-border shadow-sm">
            <CardHeader className="pb-3 border-b border-border">
              <CardTitle className="text-sm font-semibold text-foreground flex items-center space-x-2">
                <Building2 className="w-4 h-4 text-primary" />
                <span>Tenant Overview</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-4 text-xs">
              <div>
                <span className="text-muted-foreground block mb-0.5">Organization Name</span>
                <span className="text-foreground font-medium text-sm">{org.name}</span>
              </div>
              <div>
                <span className="text-muted-foreground block mb-0.5">Slug</span>
                <span className="text-foreground font-mono">{org.slug}</span>
              </div>
              <div>
                <span className="text-muted-foreground block mb-0.5">Registration Date</span>
                <span className="text-foreground flex items-center space-x-1.5 mt-0.5">
                  <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                  <span>
                    {new Date(org.created_at).toLocaleDateString(undefined, {
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </span>
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block mb-0.5">Last Updated</span>
                <span className="text-foreground flex items-center space-x-1.5 mt-0.5">
                  <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                  <span>{new Date(org.updated_at).toLocaleString()}</span>
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Column 2: Owner Contact */}
          <Card className="bg-card border-border shadow-sm">
            <CardHeader className="pb-3 border-b border-border">
              <CardTitle className="text-sm font-semibold text-foreground flex items-center space-x-2">
                <User className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <span>Owner & Primary Contact</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-4 text-xs">
              {org.owner ? (
                <>
                  <div>
                    <span className="text-muted-foreground block mb-0.5">Full Name</span>
                    <span className="text-foreground font-medium text-sm">
                      {org.owner.full_name}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block mb-0.5">Email Address</span>
                    <span className="text-foreground flex items-center space-x-1.5 mt-0.5">
                      <Mail className="w-3.5 h-3.5 text-muted-foreground" />
                      <a
                        href={`mailto:${org.owner.email}`}
                        className="text-primary hover:underline"
                      >
                        {org.owner.email}
                      </a>
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block mb-0.5">Owner User ID</span>
                    <span className="text-muted-foreground font-mono text-[11px]">
                      {org.owner.id}
                    </span>
                  </div>
                </>
              ) : (
                <div className="py-6 text-center text-muted-foreground">
                  No owner account attached.
                </div>
              )}
            </CardContent>
          </Card>

          {/* Column 3: Operational Activity */}
          <Card className="bg-card border-border shadow-sm">
            <CardHeader className="pb-3 border-b border-border">
              <CardTitle className="text-sm font-semibold text-foreground flex items-center space-x-2">
                <Flame className="w-4 h-4 text-amber-500" />
                <span>Operational Activity</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5 grid grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-muted/40 border border-border text-center">
                <Users className="w-5 h-5 text-primary mx-auto mb-1.5" />
                <div className="text-2xl font-bold text-foreground">{org.members_count}</div>
                <div className="text-[11px] text-muted-foreground uppercase mt-0.5 tracking-wider">
                  Active Members
                </div>
              </div>
              <div className="p-4 rounded-xl bg-muted/40 border border-border text-center">
                <Flame className="w-5 h-5 text-amber-500 mx-auto mb-1.5" />
                <div className="text-2xl font-bold text-foreground">{org.incidents_count}</div>
                <div className="text-[11px] text-muted-foreground uppercase mt-0.5 tracking-wider">
                  Total Incidents
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Commercial Subscription & Assigned Plan Tier (Phase 03B) */}
        <Card className="bg-card border-border shadow-xs overflow-hidden">
          <CardHeader className="pb-3 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <CardTitle className="text-sm font-semibold text-foreground flex items-center space-x-2">
              <CreditCard className="w-4 h-4 text-primary shrink-0" />
              <span>Assigned Subscription & Commercial Plan</span>
            </CardTitle>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setIsAssignPlanModalOpen(true)}
              className="text-xs h-8 self-start sm:self-auto shrink-0"
            >
              <Layers className="w-3.5 h-3.5 mr-1.5" />
              {subscription?.plan ? 'Change Plan' : 'Assign Plan'}
            </Button>
          </CardHeader>

          <CardContent className="p-4 sm:p-5 text-xs">
            {isSubLoading ? (
              <div className="py-6 text-center text-muted-foreground">
                <Loading text="Loading subscription details..." />
              </div>
            ) : subscription?.plan ? (
              <div className="space-y-4 sm:space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-muted/30 border border-border">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-foreground">
                        {subscription.plan.name}
                      </h3>
                      <Link
                        to={`/app/platform/plans/${subscription.plan.id}`}
                        className="text-primary hover:underline flex items-center space-x-0.5 text-xs font-semibold"
                      >
                        <span className="font-mono">{subscription.plan.code}</span>
                        <ExternalLink className="w-3 h-3 ml-0.5" />
                      </Link>
                      <Badge
                        variant="default"
                        className={
                          subscription.status === 'ACTIVE'
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                            : subscription.status === 'TRIALING'
                            ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20'
                            : ''
                        }
                      >
                        {subscription.status}
                      </Badge>
                      {subscription.is_trial_active && (
                        <Badge variant="secondary" className="text-[10px]">
                          {subscription.days_remaining_in_trial} days left in trial
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {subscription.plan.description || 'Commercial tier governing tenant entitlements.'}
                    </p>
                  </div>

                  <div className="text-left sm:text-right pt-3 sm:pt-0 sm:border-l sm:border-border sm:pl-6 border-t sm:border-t-0 border-border shrink-0">
                    <span className="text-lg font-extrabold text-foreground block">
                      {subscription.billing_cycle === 'YEARLY'
                        ? `${Number(subscription.plan.price_yearly).toLocaleString()} ${subscription.plan.currency} / yr`
                        : `${Number(subscription.plan.price_monthly).toLocaleString()} ${subscription.plan.currency} / mo`}
                    </span>
                    <span className="text-[11px] text-muted-foreground capitalize">
                      {subscription.billing_cycle?.toLowerCase()} Billing
                    </span>
                    {subscription.current_period_end && (
                      <span className="text-[10px] text-muted-foreground block mt-1 font-mono">
                        Term:{' '}
                        {subscription.current_period_start
                          ? `${new Date(subscription.current_period_start).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – `
                          : ''}
                        {new Date(subscription.current_period_end).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                    )}
                  </div>
                </div>

                {/* Seat Capacity Progress & Usage */}
                <div className="p-3.5 sm:p-4 rounded-xl border border-border bg-card space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs font-medium">
                    <span className="text-foreground flex items-center space-x-1.5">
                      <Users className="w-4 h-4 text-primary shrink-0" />
                      <span>Member Capacity Utilization</span>
                    </span>
                    <span className="text-muted-foreground">
                      {subscription.seat_usage?.is_unlimited ? (
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          {subscription.seat_usage.active_members_count} Members (Unlimited Seats)
                        </span>
                      ) : (
                        <span>
                          <strong className="text-foreground">
                            {subscription.seat_usage?.active_members_count}
                          </strong>{' '}
                          of {subscription.seat_usage?.max_agents} seats occupied ({subscription.seat_usage?.seats_available} available)
                        </span>
                      )}
                    </span>
                  </div>

                  {/* Progress bar */}
                  {!subscription.seat_usage?.is_unlimited && (
                    <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          (subscription.seat_usage?.active_members_count || 0) >=
                          (subscription.seat_usage?.max_agents || 1)
                            ? 'bg-rose-500'
                            : (subscription.seat_usage?.active_members_count || 0) /
                                (subscription.seat_usage?.max_agents || 1) >=
                              0.8
                            ? 'bg-amber-500'
                            : 'bg-primary'
                        }`}
                        style={{
                          width: `${Math.min(
                            100,
                            ((subscription.seat_usage?.active_members_count || 0) /
                              (subscription.seat_usage?.max_agents || 1)) *
                              100
                          )}%`,
                        }}
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">
                      Included Capabilities:
                    </span>
                    <Badge
                      variant="outline"
                      className={
                        subscription.plan.feature_flags?.custom_sla
                          ? 'bg-emerald-500/5 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                          : 'opacity-40 text-muted-foreground'
                      }
                    >
                      Custom SLA
                    </Badge>
                    <Badge
                      variant="outline"
                      className={
                        subscription.plan.feature_flags?.export_reports
                          ? 'bg-emerald-500/5 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                          : 'opacity-40 text-muted-foreground'
                      }
                    >
                      Reports Export
                    </Badge>
                    <Badge
                      variant="outline"
                      className={
                        subscription.plan.feature_flags?.api_access
                          ? 'bg-emerald-500/5 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                          : 'opacity-40 text-muted-foreground'
                      }
                    >
                      REST API
                    </Badge>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-6 space-y-3">
                <CreditCard className="w-8 h-8 text-muted-foreground mx-auto opacity-50" />
                <div>
                  <h4 className="font-semibold text-foreground">No Plan Assigned</h4>
                  <p className="text-muted-foreground text-xs max-w-sm mx-auto mt-0.5">
                    This organization currently has no active commercial subscription tier assigned.
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => setIsAssignPlanModalOpen(true)}
                  className="mt-2"
                >
                  <Layers className="w-3.5 h-3.5 mr-1.5" />
                  Assign Subscription Plan
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Platform Billing & Payment Ledger (Capability 04 - Phase 04A) */}
        <PlatformBillingLedgerCard
          organizationId={org.id}
          organizationName={org.name}
        />

        {/* Recent Audit Activity Timeline */}
        <Card className="bg-card border-border shadow-sm">
          <CardHeader className="pb-3 border-b border-border">
            <CardTitle className="text-sm font-semibold text-foreground flex items-center space-x-2">
              <History className="w-4 h-4 text-primary" />
              <span>Administrative & Security Audit History</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            {!org.recent_audit_logs || org.recent_audit_logs.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-6">
                No recent administrative events recorded for this organization.
              </p>
            ) : (
              <div className="space-y-4">
                {org.recent_audit_logs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3.5 rounded-lg bg-muted/40 border border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-semibold text-foreground font-mono">
                          {log.action}
                        </span>
                        <span className="text-muted-foreground">by {log.actor_email}</span>
                      </div>
                      {log.changes && Object.keys(log.changes).length > 0 && (
                        <div className="mt-1 text-muted-foreground font-mono text-[11px]">
                          {typeof log.changes.reason === 'string'
                            ? `Reason: ${log.changes.reason}`
                            : JSON.stringify(log.changes)}
                        </div>
                      )}
                    </div>
                    <div className="text-muted-foreground whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </main>

      {/* Lifecycle Transition Modal */}
      {org && (
        <StatusTransitionModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onConfirm={handleConfirmAction}
          organizationName={org.name}
          actionType={actionType}
          isLoading={
            suspendMutation.isPending ||
            reactivateMutation.isPending ||
            archiveMutation.isPending ||
            unarchiveMutation.isPending
          }
        />
      )}

      {/* Assign Plan Modal (Phase 03B) */}
      {org && (
        <AssignPlanModal
          isOpen={isAssignPlanModalOpen}
          onClose={() => setIsAssignPlanModalOpen(false)}
          onConfirm={handleAssignPlan}
          organizationId={org.id}
          organizationName={org.name}
          currentSubscription={subscription}
          isLoading={assignPlanMutation.isPending}
        />
      )}
    </div>
  );
}
