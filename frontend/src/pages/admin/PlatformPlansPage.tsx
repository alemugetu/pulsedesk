/**
 * PlatformPlansPage - Capability 03 — Phase 03B.
 *
 * Commercial subscription plan catalog, pricing configuration,
 * seat limits, and lifecycle management for platform staff.
 */

import { useState } from 'react';
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  ExternalLink,
  Layers,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  Shield,
  Sparkles,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Loading } from '../../components/ui/Loading';
import { PlanFormModal } from '../../features/platform/components/PlanFormModal';
import { PlanStatusModal } from '../../features/platform/components/PlanStatusModal';
import { PlatformHeader } from '../../features/platform/components/PlatformHeader';
import {
  useCreatePlatformPlan,
  usePlatformPlans,
  useTransitionPlanStatus,
  useUpdatePlatformPlan,
} from '../../features/platform/hooks/usePlatformPlans';
import type {
  Plan,
  PlanCreatePayload,
  PlanStatus,
  PlanUpdatePayload,
} from '../../features/platform/types/subscriptions';

export function PlatformPlansPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [includeArchived, setIncludeArchived] = useState<boolean>(false);

  // Modal states
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);

  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [targetStatusPlan, setTargetStatusPlan] = useState<Plan | null>(null);
  const [targetStatus, setTargetStatus] = useState<PlanStatus>('ACTIVE');

  // Queries & Mutations
  const {
    data: plans = [],
    isLoading,
    error,
  } = usePlatformPlans({
    search: searchTerm,
    status: statusFilter,
    include_archived: includeArchived,
  });

  const createPlanMutation = useCreatePlatformPlan();
  const updatePlanMutation = useUpdatePlatformPlan();
  const transitionStatusMutation = useTransitionPlanStatus();

  // Metrics calculations
  const totalPlans = plans.length;
  const activePlans = plans.filter((p) => p.status === 'ACTIVE').length;
  const inactivePlans = plans.filter((p) => p.status === 'INACTIVE').length;
  const defaultPlan = plans.find((p) => p.is_default);

  // Handlers
  const handleOpenCreateModal = () => {
    setEditingPlan(null);
    setIsFormModalOpen(true);
  };

  const handleOpenEditModal = (plan: Plan) => {
    setEditingPlan(plan);
    setIsFormModalOpen(true);
  };

  const handleOpenStatusModal = (plan: Plan, newStatus: PlanStatus) => {
    setTargetStatusPlan(plan);
    setTargetStatus(newStatus);
    setIsStatusModalOpen(true);
  };

  const handleSavePlan = async (payload: PlanCreatePayload | PlanUpdatePayload) => {
    if (editingPlan) {
      await updatePlanMutation.mutateAsync({
        id: editingPlan.id,
        payload: payload as PlanUpdatePayload,
      });
    } else {
      await createPlanMutation.mutateAsync(payload as PlanCreatePayload);
    }
  };

  const handleConfirmStatusChange = async (status: PlanStatus) => {
    if (targetStatusPlan) {
      await transitionStatusMutation.mutateAsync({
        id: targetStatusPlan.id,
        status,
      });
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <PlatformHeader />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Page Title & Action */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center space-x-2">
              <Layers className="w-6 h-6 text-primary" />
              <span>Subscription & Plan Tiers</span>
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Configure commercial tiers, agent seat capacities, feature limits, and self-serve onboarding defaults.
            </p>
          </div>
          <Button onClick={handleOpenCreateModal} className="shrink-0 shadow-sm">
            <Plus className="w-4 h-4 mr-2" />
            Provision New Plan
          </Button>
        </div>

        {/* Aggregate Metrics Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          <Card className="bg-card border-border shadow-xs">
            <CardContent className="p-3.5 sm:p-4 flex items-center space-x-3">
              <div className="p-2 sm:p-2.5 rounded-xl bg-primary/10 text-primary shrink-0">
                <Layers className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] sm:text-xs text-muted-foreground font-medium uppercase tracking-wider truncate">
                  Total Tiers
                </div>
                <div className="text-lg sm:text-xl font-bold text-foreground mt-0.5">{totalPlans}</div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border shadow-xs">
            <CardContent className="p-3.5 sm:p-4 flex items-center space-x-3">
              <div className="p-2 sm:p-2.5 rounded-xl bg-emerald-500/10 text-emerald-500 shrink-0">
                <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] sm:text-xs text-muted-foreground font-medium uppercase tracking-wider truncate">
                  Active Plans
                </div>
                <div className="text-lg sm:text-xl font-bold text-foreground mt-0.5">{activePlans}</div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border shadow-xs">
            <CardContent className="p-3.5 sm:p-4 flex items-center space-x-3">
              <div className="p-2 sm:p-2.5 rounded-xl bg-amber-500/10 text-amber-500 shrink-0">
                <PauseCircle className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] sm:text-xs text-muted-foreground font-medium uppercase tracking-wider truncate">
                  Inactive / Hidden
                </div>
                <div className="text-lg sm:text-xl font-bold text-foreground mt-0.5">{inactivePlans}</div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border shadow-xs">
            <CardContent className="p-3.5 sm:p-4 flex items-center space-x-3">
              <div className="p-2 sm:p-2.5 rounded-xl bg-purple-500/10 text-purple-500 shrink-0">
                <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] sm:text-xs text-muted-foreground font-medium uppercase tracking-wider truncate">
                  Default Signup
                </div>
                <div className="text-xs sm:text-sm font-bold text-foreground truncate mt-0.5">
                  {defaultPlan ? defaultPlan.name : 'None Assigned'}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-card p-3 rounded-xl border border-border shadow-xs">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search plans by name or slug..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 text-xs"
            />
          </div>

          <div className="flex items-center space-x-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs rounded-lg border border-input bg-background px-3 py-2 text-foreground"
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">Active Tiers</option>
              <option value="INACTIVE">Inactive Tiers</option>
              <option value="ARCHIVED">Archived Tiers</option>
            </select>

            <label className="flex items-center space-x-1.5 text-xs text-muted-foreground select-none cursor-pointer">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
                className="w-3.5 h-3.5 rounded-sm border-input text-primary"
              />
              <span>Include Archived</span>
            </label>
          </div>
        </div>

        {/* Error Notification */}
        {error && (
          <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-center space-x-2">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>
              {error instanceof Error ? error.message : 'Failed to retrieve plans catalog.'}
            </span>
          </div>
        )}

        {/* Loading State */}
        {isLoading && (
          <div className="py-16">
            <Loading text="Loading platform plans catalog..." />
          </div>
        )}

        {/* Plans Directory Grid */}
        {!isLoading && plans.length === 0 && (
          <div className="text-center py-16 bg-card rounded-2xl border border-border p-8">
            <Layers className="w-12 h-12 text-muted-foreground mx-auto mb-3 opacity-60" />
            <h3 className="text-base font-semibold text-foreground">No subscription plans found</h3>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
              {searchTerm || statusFilter
                ? 'Try adjusting your search query or filter parameters.'
                : 'Get started by creating your first commercial subscription plan.'}
            </p>
            {!searchTerm && !statusFilter && (
              <Button onClick={handleOpenCreateModal} size="sm" className="mt-4">
                <Plus className="w-4 h-4 mr-1.5" />
                Provision Plan
              </Button>
            )}
          </div>
        )}

        {!isLoading && plans.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {plans.map((plan) => {
              const isArchived = plan.status === 'ARCHIVED';
              const isActive = plan.status === 'ACTIVE';

              return (
                <Card
                  key={plan.id}
                  className={`bg-card border-border shadow-xs hover:shadow-md transition-all flex flex-col overflow-hidden ${
                    plan.is_default ? 'ring-2 ring-primary/40' : ''
                  }`}
                >
                  {/* Card Header Banner */}
                  <div className="p-5 border-b border-border space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <h2 className="font-bold text-base text-foreground">{plan.name}</h2>
                        {plan.is_default && (
                          <Badge
                            variant="secondary"
                            className="bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300 border-purple-200 dark:border-purple-800 text-[10px]"
                          >
                            Default Signup
                          </Badge>
                        )}
                      </div>

                      <Badge
                        variant={
                          isActive
                            ? 'default'
                            : isArchived
                            ? 'destructive'
                            : 'secondary'
                        }
                        className={
                          isActive
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                            : ''
                        }
                      >
                        {plan.status}
                      </Badge>
                    </div>

                    <div className="flex items-center space-x-2">
                      <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-muted text-muted-foreground border border-border">
                        {plan.code}
                      </span>
                      {plan.trial_days > 0 && (
                        <span className="text-[11px] text-muted-foreground">
                          {plan.trial_days}-Day Trial
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-muted-foreground line-clamp-2 min-h-[2rem]">
                      {plan.description || 'No tier description provided.'}
                    </p>
                  </div>

                  {/* Pricing & Limits Section */}
                  <div className="p-5 space-y-4 flex-1 text-xs">
                    {/* Price display */}
                    <div className="flex items-baseline space-x-2">
                      <span className="text-2xl font-extrabold text-foreground">
                        {Number(plan.price_monthly).toLocaleString()} {plan.currency}
                      </span>
                      <span className="text-muted-foreground text-xs">/ month</span>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Billed annually at {Number(plan.price_yearly).toLocaleString()} {plan.currency} / yr
                    </div>

                    {/* Capacity Limits */}
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border">
                      <div className="p-2.5 rounded-lg bg-muted/40 border border-border text-center">
                        <Users className="w-4 h-4 text-primary mx-auto mb-1" />
                        <span className="font-bold text-foreground block text-sm">
                          {plan.max_agents === 0 ? 'Unlimited' : `${plan.max_agents} Seats`}
                        </span>
                        <span className="text-[10px] text-muted-foreground uppercase">
                          Max Agents
                        </span>
                      </div>
                      <div className="p-2.5 rounded-lg bg-muted/40 border border-border text-center">
                        <Shield className="w-4 h-4 text-primary mx-auto mb-1" />
                        <span className="font-bold text-foreground block text-sm">
                          {plan.max_teams === 0 ? 'Unlimited' : `${plan.max_teams} Teams`}
                        </span>
                        <span className="text-[10px] text-muted-foreground uppercase">
                          Max Teams
                        </span>
                      </div>
                    </div>

                    {/* Subscriber counter */}
                    <div className="flex items-center justify-between text-xs py-1 px-2.5 rounded-md bg-muted/20 border border-border">
                      <span className="text-muted-foreground">Subscribers</span>
                      <span className="font-semibold text-foreground">
                        {plan.active_subscriptions_count || 0} active tenant
                        {plan.active_subscriptions_count === 1 ? '' : 's'}
                      </span>
                    </div>

                    {/* Key Feature Entitlements */}
                    <div className="space-y-1 pt-1">
                      <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider block mb-1.5">
                        Feature Entitlements
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        <Badge
                          variant="outline"
                          className={
                            plan.feature_flags?.custom_sla
                              ? 'bg-emerald-500/5 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                              : 'opacity-40 text-muted-foreground'
                          }
                        >
                          Custom SLA
                        </Badge>
                        <Badge
                          variant="outline"
                          className={
                            plan.feature_flags?.export_reports
                              ? 'bg-emerald-500/5 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                              : 'opacity-40 text-muted-foreground'
                          }
                        >
                          Reports Export
                        </Badge>
                        <Badge
                          variant="outline"
                          className={
                            plan.feature_flags?.api_access
                              ? 'bg-emerald-500/5 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                              : 'opacity-40 text-muted-foreground'
                          }
                        >
                          REST API
                        </Badge>
                      </div>
                    </div>
                  </div>

                  {/* Card Actions Footer */}
                  <div className="p-3.5 sm:p-4 bg-muted/20 border-t border-border flex flex-wrap items-center justify-between gap-2">
                    <Link
                      to={`/app/platform/plans/${plan.id}`}
                      className="text-xs font-semibold text-primary hover:underline flex items-center space-x-1"
                    >
                      <span>View Details</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {!isArchived && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenEditModal(plan)}
                          className="text-xs h-7 px-2"
                        >
                          Edit
                        </Button>
                      )}

                      {/* Status toggle buttons */}
                      {isActive && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenStatusModal(plan, 'INACTIVE')}
                          className="text-xs text-amber-600 hover:text-amber-700 h-7 px-2"
                          title="Deactivate plan"
                        >
                          <PauseCircle className="w-3.5 h-3.5 mr-1" />
                          Deactivate
                        </Button>
                      )}

                      {plan.status === 'INACTIVE' && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenStatusModal(plan, 'ACTIVE')}
                          className="text-xs text-emerald-600 hover:text-emerald-700 h-7 px-2"
                          title="Activate plan"
                        >
                          <PlayCircle className="w-3.5 h-3.5 mr-1" />
                          Activate
                        </Button>
                      )}

                      {!isArchived && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenStatusModal(plan, 'ARCHIVED')}
                          className="text-xs text-rose-600 hover:text-rose-700 h-7 px-2"
                          title="Archive plan"
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </main>

      {/* Plan Form Modal (Create / Edit) */}
      <PlanFormModal
        isOpen={isFormModalOpen}
        onClose={() => setIsFormModalOpen(false)}
        onSubmit={handleSavePlan}
        plan={editingPlan}
        isLoading={createPlanMutation.isPending || updatePlanMutation.isPending}
      />

      {/* Plan Status Confirmation Modal */}
      <PlanStatusModal
        isOpen={isStatusModalOpen}
        onClose={() => setIsStatusModalOpen(false)}
        onConfirm={handleConfirmStatusChange}
        plan={targetStatusPlan}
        targetStatus={targetStatus}
        isLoading={transitionStatusMutation.isPending}
      />
    </div>
  );
}

export default PlatformPlansPage;
