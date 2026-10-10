/**
 * PlatformPlanDetailPage - Capability 03 — Phase 03B.
 *
 * Detailed plan configuration, seat limits, pricing breakdown,
 * and lifecycle controls for platform staff.
 */

import { useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Check,
  CheckCircle2,
  Coins,
  Edit,
  PauseCircle,
  PlayCircle,
  Shield,
  Sparkles,
  Users,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { Loading } from '../../components/ui/Loading';
import { PlanFormModal } from '../../features/platform/components/PlanFormModal';
import { PlanStatusModal } from '../../features/platform/components/PlanStatusModal';
import { PlatformHeader } from '../../features/platform/components/PlatformHeader';
import {
  usePlatformPlanDetail,
  useTransitionPlanStatus,
  useUpdatePlatformPlan,
} from '../../features/platform/hooks/usePlatformPlans';
import type {
  PlanCreatePayload,
  PlanStatus,
  PlanUpdatePayload,
} from '../../features/platform/types/subscriptions';

export function PlatformPlanDetailPage() {
  const { planId } = useParams<{ planId: string }>();

  const { data: plan, isLoading, error } = usePlatformPlanDetail(planId || '');

  // Modals
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [targetStatus, setTargetStatus] = useState<PlanStatus>('ACTIVE');

  const updatePlanMutation = useUpdatePlatformPlan();
  const transitionStatusMutation = useTransitionPlanStatus();

  const handleUpdate = async (payload: PlanCreatePayload | PlanUpdatePayload) => {
    if (!plan) return;
    await updatePlanMutation.mutateAsync({
      id: plan.id,
      payload: payload as PlanUpdatePayload,
    });
  };

  const handleStatusTransition = async (status: PlanStatus) => {
    if (!plan) return;
    await transitionStatusMutation.mutateAsync({
      id: plan.id,
      status,
    });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col">
        <PlatformHeader />
        <main className="flex-1 flex items-center justify-center">
          <Loading text="Loading plan details..." />
        </main>
      </div>
    );
  }

  if (error || !plan) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col">
        <PlatformHeader />
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-4">
          <Link
            to="/app/platform/plans"
            className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center space-x-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Plans Catalog</span>
          </Link>
          <div className="p-6 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-center space-x-2">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>
              {error instanceof Error ? error.message : 'Plan tier not found.'}
            </span>
          </div>
        </main>
      </div>
    );
  }

  const isArchived = plan.status === 'ARCHIVED';
  const isActive = plan.status === 'ACTIVE';

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <PlatformHeader />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Navigation Breadcrumbs */}
        <div className="flex items-center space-x-2 text-xs text-muted-foreground">
          <Link to="/app/platform/plans" className="hover:text-foreground flex items-center space-x-1">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Plans Catalog</span>
          </Link>
          <span>/</span>
          <span className="text-foreground font-semibold">{plan.name}</span>
        </div>

        {/* Plan Header Card */}
        <div className="bg-card border border-border rounded-xl p-4 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">{plan.name}</h1>
              <span className="font-mono text-xs px-2.5 py-0.5 rounded-md bg-muted text-muted-foreground border border-border">
                {plan.code}
              </span>
              <Badge
                variant={
                  isActive ? 'default' : isArchived ? 'destructive' : 'secondary'
                }
                className={
                  isActive
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                    : ''
                }
              >
                {plan.status}
              </Badge>
              {plan.is_default && (
                <Badge
                  variant="secondary"
                  className="bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300 border-purple-200 dark:border-purple-800 text-xs"
                >
                  <Sparkles className="w-3 h-3 mr-1" />
                  Default Signup Tier
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground max-w-2xl">
              {plan.description || 'No marketing description provided for this tier.'}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!isArchived && (
              <Button variant="outline" size="sm" onClick={() => setIsEditModalOpen(true)}>
                <Edit className="w-3.5 h-3.5 mr-1.5" />
                Edit Plan
              </Button>
            )}

            {isActive && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setTargetStatus('INACTIVE');
                  setIsStatusModalOpen(true);
                }}
                className="text-amber-600 hover:text-amber-700"
              >
                <PauseCircle className="w-3.5 h-3.5 mr-1.5" />
                Deactivate
              </Button>
            )}

            {plan.status === 'INACTIVE' && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setTargetStatus('ACTIVE');
                  setIsStatusModalOpen(true);
                }}
                className="text-emerald-600 hover:text-emerald-700"
              >
                <PlayCircle className="w-3.5 h-3.5 mr-1.5" />
                Activate
              </Button>
            )}

            {!isArchived && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setTargetStatus('ARCHIVED');
                  setIsStatusModalOpen(true);
                }}
                className="text-rose-600 hover:text-rose-700"
              >
                <Archive className="w-3.5 h-3.5 mr-1.5" />
                Archive
              </Button>
            )}
          </div>
        </div>

        {/* 3-Column Specifications Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Column 1: Pricing & Commercial */}
          <Card className="bg-card border-border shadow-xs">
            <CardHeader className="pb-3 border-b border-border">
              <CardTitle className="text-sm font-semibold text-foreground flex items-center space-x-2">
                <Coins className="w-4 h-4 text-primary" />
                <span>Pricing & Billing</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-4 text-xs">
              <div>
                <span className="text-muted-foreground block mb-0.5">Monthly Charge</span>
                <span className="text-xl font-bold text-foreground">
                  {Number(plan.price_monthly).toLocaleString()} {plan.currency}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block mb-0.5">Yearly Charge</span>
                <span className="text-base font-semibold text-foreground">
                  {Number(plan.price_yearly).toLocaleString()} {plan.currency} / year
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block mb-0.5">Free Trial Duration</span>
                <span className="text-foreground font-medium">
                  {plan.trial_days > 0 ? `${plan.trial_days} Days` : 'No Free Trial (0 Days)'}
                </span>
              </div>
              <div className="pt-2 border-t border-border">
                <span className="text-muted-foreground block mb-0.5">Active Subscribers</span>
                <span className="text-foreground font-semibold flex items-center space-x-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  <span>
                    {plan.active_subscriptions_count || 0} organizations currently subscribed
                  </span>
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Column 2: Capacity & Limits */}
          <Card className="bg-card border-border shadow-xs">
            <CardHeader className="pb-3 border-b border-border">
              <CardTitle className="text-sm font-semibold text-foreground flex items-center space-x-2">
                <Users className="w-4 h-4 text-primary" />
                <span>Capacity Constraints</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-4 text-xs">
              <div className="p-4 rounded-xl bg-muted/40 border border-border flex items-center justify-between">
                <div>
                  <span className="text-muted-foreground block text-[11px] uppercase tracking-wider">
                    Agent Seat Limit
                  </span>
                  <span className="text-lg font-bold text-foreground mt-0.5 block">
                    {plan.max_agents === 0 ? 'Unlimited Seats' : `${plan.max_agents} Agent Seats`}
                  </span>
                </div>
                <Users className="w-6 h-6 text-primary opacity-60" />
              </div>

              <div className="p-4 rounded-xl bg-muted/40 border border-border flex items-center justify-between">
                <div>
                  <span className="text-muted-foreground block text-[11px] uppercase tracking-wider">
                    Departmental Teams
                  </span>
                  <span className="text-lg font-bold text-foreground mt-0.5 block">
                    {plan.max_teams === 0 ? 'Unlimited Teams' : `${plan.max_teams} Teams`}
                  </span>
                </div>
                <Shield className="w-6 h-6 text-primary opacity-60" />
              </div>

              <div className="pt-2 border-t border-border space-y-1">
                <span className="text-[11px] text-muted-foreground block">
                  Created:{' '}
                  <span className="text-foreground">
                    {new Date(plan.created_at).toLocaleDateString()}
                  </span>
                </span>
                <span className="text-[11px] text-muted-foreground block">
                  Last Updated:{' '}
                  <span className="text-foreground">
                    {new Date(plan.updated_at).toLocaleString()}
                  </span>
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Column 3: Feature Entitlement Flags */}
          <Card className="bg-card border-border shadow-xs">
            <CardHeader className="pb-3 border-b border-border">
              <CardTitle className="text-sm font-semibold text-foreground flex items-center space-x-2">
                <Shield className="w-4 h-4 text-primary" />
                <span>Feature Flags</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between p-2 rounded-lg bg-muted/30 border border-border">
                <span className="font-medium text-foreground">Custom SLA Policies</span>
                <Badge
                  variant={plan.feature_flags?.custom_sla ? 'default' : 'outline'}
                  className={
                    plan.feature_flags?.custom_sla
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                      : 'opacity-50'
                  }
                >
                  {plan.feature_flags?.custom_sla ? 'Enabled' : 'Disabled'}
                </Badge>
              </div>

              <div className="flex items-center justify-between p-2 rounded-lg bg-muted/30 border border-border">
                <span className="font-medium text-foreground">Report Exports (CSV/PDF)</span>
                <Badge
                  variant={plan.feature_flags?.export_reports ? 'default' : 'outline'}
                  className={
                    plan.feature_flags?.export_reports
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                      : 'opacity-50'
                  }
                >
                  {plan.feature_flags?.export_reports ? 'Enabled' : 'Disabled'}
                </Badge>
              </div>

              <div className="flex items-center justify-between p-2 rounded-lg bg-muted/30 border border-border">
                <span className="font-medium text-foreground">REST API Access</span>
                <Badge
                  variant={plan.feature_flags?.api_access ? 'default' : 'outline'}
                  className={
                    plan.feature_flags?.api_access
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                      : 'opacity-50'
                  }
                >
                  {plan.feature_flags?.api_access ? 'Enabled' : 'Disabled'}
                </Badge>
              </div>

              <div className="flex items-center justify-between p-2 rounded-lg bg-muted/30 border border-border">
                <span className="font-medium text-foreground">24/7 Priority Support</span>
                <Badge
                  variant={plan.feature_flags?.priority_support ? 'default' : 'outline'}
                  className={
                    plan.feature_flags?.priority_support
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                      : 'opacity-50'
                  }
                >
                  {plan.feature_flags?.priority_support ? 'Enabled' : 'Disabled'}
                </Badge>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Marketing Feature Bullets Card */}
        <Card className="bg-card border-border shadow-xs">
          <CardHeader className="pb-3 border-b border-border">
            <CardTitle className="text-sm font-semibold text-foreground flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              <span>Marketing Capability Highlights</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            {plan.features_list && plan.features_list.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {plan.features_list.map((feature, idx) => (
                  <div
                    key={idx}
                    className="flex items-center space-x-2.5 p-3 rounded-lg bg-muted/30 border border-border text-xs text-foreground"
                  >
                    <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>{feature}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-muted-foreground italic">
                No feature bullet points configured for this tier.
              </div>
            )}
          </CardContent>
        </Card>
      </main>

      {/* Plan Form Modal (Edit) */}
      <PlanFormModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onSubmit={handleUpdate}
        plan={plan}
        isLoading={updatePlanMutation.isPending}
      />

      {/* Plan Status Confirmation Modal */}
      <PlanStatusModal
        isOpen={isStatusModalOpen}
        onClose={() => setIsStatusModalOpen(false)}
        onConfirm={handleStatusTransition}
        plan={plan}
        targetStatus={targetStatus}
        isLoading={transitionStatusMutation.isPending}
      />
    </div>
  );
}
