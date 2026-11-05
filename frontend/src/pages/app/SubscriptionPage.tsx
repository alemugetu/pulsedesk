/**
 * Tenant Subscription & Plan Upgrade Center.
 * Startup Capability 03 & 04.
 *
 * Dedicated subscription page providing:
 * - Commercial plan tier comparison (Starter, Professional, Enterprise)
 * - Monthly vs Annually billing cycle toggle with discount pill
 * - Feature comparison matrix inspired by modern SaaS benchmarks
 * - Direct upgrade triggers routing to Chapa and Manual Bank Transfer choices
 * - Tenant seat & entitlement quotas
 * - Transaction & billing history with invoice downloads
 */

import {
  ArrowUpRight,
  Calendar,
  Check,
  Gauge,
  Layers,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '../../components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { Loading } from '../../components/ui/Loading';
import {
  BillingHistoryCard,
  ChapaCheckoutModal,
  ManualPaymentModal,
  PaymentMethodChoiceModal,
  useAvailablePlans,
} from '../../features/billing';
import { OrganizationBrand } from '../../features/organizations/components/OrganizationBrand';
import { useOrganizationContext } from '../../features/organizations/context/organizationContextDef';
import { useTenantSubscription } from '../../features/subscriptions';
import type { TenantPlanInfo } from '../../features/subscriptions/types/tenantSubscription';
import { cn } from '../../utils/cn';

interface ComparisonFeatureRow {
  key: string;
  label: string;
  description: string;
  starter: { type: 'bool' | 'text'; value: boolean | string };
  professional: { type: 'bool' | 'text'; value: boolean | string };
  enterprise: { type: 'bool' | 'text'; value: boolean | string };
}

const COMPARISON_FEATURES: ComparisonFeatureRow[] = [
  {
    key: 'agents',
    label: 'Agent Seats Quota',
    description: 'Number of active support responders and technicians allowed.',
    starter: { type: 'text', value: 'Up to 3 Seats' },
    professional: { type: 'text', value: 'Up to 15 Seats' },
    enterprise: { type: 'text', value: 'Unlimited' },
  },
  {
    key: 'teams',
    label: 'Department Support Teams',
    description: 'Separate support queues for IT, Facilities, Ops, and HR (multi-queue routing in rollout).',
    starter: { type: 'text', value: '1 Team' },
    professional: { type: 'text', value: 'Up to 5 Teams' },
    enterprise: { type: 'text', value: 'Unlimited' },
  },
  {
    key: 'core_incidents',
    label: 'Core Incident Management',
    description: 'Ticket assignment, priority classification, and real-time updates.',
    starter: { type: 'bool', value: true },
    professional: { type: 'bool', value: true },
    enterprise: { type: 'bool', value: true },
  },
  {
    key: 'custom_sla',
    label: 'Custom SLA Targets & Policies',
    description: 'Configure bespoke response & resolution deadlines per priority.',
    starter: { type: 'bool', value: false },
    professional: { type: 'bool', value: true },
    enterprise: { type: 'bool', value: true },
  },
  {
    key: 'escalations',
    label: 'Multi-Level Escalation Routing',
    description: 'Automated notification & reassignment when SLA is near breach.',
    starter: { type: 'bool', value: false },
    professional: { type: 'bool', value: true },
    enterprise: { type: 'bool', value: true },
  },
  {
    key: 'report_exports',
    label: 'Operational Reports (CSV/PDF)',
    description: 'Download executive resolution summaries and incident audits.',
    starter: { type: 'bool', value: false },
    professional: { type: 'bool', value: true },
    enterprise: { type: 'bool', value: true },
  },
  {
    key: 'api_access',
    label: 'REST API & Webhooks Access',
    description: 'Programmatic integration into internal monitoring systems.',
    starter: { type: 'bool', value: false },
    professional: { type: 'bool', value: true },
    enterprise: { type: 'bool', value: true },
  },
  {
    key: 'payments',
    label: 'Ethiopian Payment Gateways',
    description: 'Pay via Chapa (Telebirr, CBE Birr, Cards) and bank transfer.',
    starter: { type: 'bool', value: false },
    professional: { type: 'bool', value: true },
    enterprise: { type: 'bool', value: true },
  },
  {
    key: 'priority_support',
    label: 'Dedicated Support SLA',
    description: 'Guaranteed platform vendor uptime SLA and response time.',
    starter: { type: 'text', value: 'Community / Email' },
    professional: { type: 'text', value: 'Priority Email' },
    enterprise: { type: 'text', value: '24/7 Account Mgr' },
  },
  {
    key: 'audit_retention',
    label: 'Audit Log Retention',
    description: 'Historical forensic logs for compliance and accountability.',
    starter: { type: 'text', value: '7 Days' },
    professional: { type: 'text', value: '90 Days' },
    enterprise: { type: 'text', value: '1 Year Retention' },
  },
  {
    key: 'ai_support',
    label: 'AI Support Revision',
    description: 'AI-assisted incident triage, resolution draft, and summarization (Enterprise Pilot).',
    starter: { type: 'bool', value: false },
    professional: { type: 'bool', value: false },
    enterprise: { type: 'bool', value: true },
  },
];

export function SubscriptionPage() {
  const { currentOrganization, hasPermission } = useOrganizationContext();
  const orgId = currentOrganization?.id || '';

  const {
    data: entitlements,
    isLoading: isEntitlementsLoading,
    planName: currentPlanName,
    planCode: currentPlanCode,
    subscriptionStatus,
    isTrialActive,
    daysRemainingInTrial,
    currentSeats,
    maxSeats,
    isUnlimitedSeats,
  } = useTenantSubscription(orgId);

  const { data: availablePlans = [], isLoading: isPlansLoading } = useAvailablePlans(orgId);

  // Billing cycle state: Monthly vs Annually
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>('YEARLY');

  // Checkout modal states
  const [targetPlan, setTargetPlan] = useState<TenantPlanInfo | null>(null);
  const [isChoiceModalOpen, setIsChoiceModalOpen] = useState(false);
  const [isChapaModalOpen, setIsChapaModalOpen] = useState(false);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);

  const canManage = hasPermission('settings.manage');

  if (!currentOrganization) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Card className="max-w-md">
          <CardContent className="pt-6">
            <p className="text-center text-muted-foreground">
              Please select an organization to view its subscription.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isEntitlementsLoading && isPlansLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loading text="Loading subscription details..." />
      </div>
    );
  }

  // Fallback plans if database is initializing or loading
  const fallbackPlans: TenantPlanInfo[] = [
    {
      id: 'plan-starter-default',
      code: 'starter',
      name: 'Starter Plan',
      description: 'For small teams getting started with incident response and core tracking.',
      price_monthly: '0.00',
      price_yearly: '0.00',
      currency: 'ETB',
      trial_days: 14,
      max_agents: 3,
      max_teams: 1,
      features_list: ['Up to 3 Agent Seats', '1 Support Team', 'Core Incidents', 'Standard SLAs'],
    },
    {
      id: 'plan-professional-default',
      code: 'professional',
      name: 'Professional Plan',
      description: 'For growing teams requiring custom SLAs, reports export, and API access.',
      price_monthly: '1500.00',
      price_yearly: '15000.00',
      currency: 'ETB',
      trial_days: 14,
      max_agents: 15,
      max_teams: 5,
      features_list: ['Up to 15 Agent Seats', '5 Department Teams', 'Custom SLAs', 'Reports Export', 'REST API'],
    },
    {
      id: 'plan-enterprise-default',
      code: 'enterprise',
      name: 'Enterprise Plan',
      description: 'For mission-critical operations with dedicated support and AI assistance.',
      price_monthly: '5000.00',
      price_yearly: '50000.00',
      currency: 'ETB',
      trial_days: 0,
      max_agents: 0,
      max_teams: 0,
      features_list: ['Unlimited Seats', 'Unlimited Teams', '24/7 Support', 'AI Support Revision', '1 Year Audit'],
    },
  ];

  const plansCatalog = availablePlans.length > 0 ? availablePlans : fallbackPlans;

  const starterPlan =
    plansCatalog.find((p) => p.code === 'starter' || Number(p.price_monthly) === 0) ||
    fallbackPlans[0];
  const professionalPlan =
    plansCatalog.find((p) => p.code === 'professional') || fallbackPlans[1];
  const enterprisePlan =
    plansCatalog.find((p) => p.code === 'enterprise') || fallbackPlans[2];

  const handleOpenUpgrade = (plan: TenantPlanInfo) => {
    if (!canManage) return;
    const isFree =
      (Number(plan.price_monthly) === 0 && Number(plan.price_yearly) === 0) ||
      plan.code.toLowerCase() === 'starter';
    if (isFree) return;
    setTargetPlan(plan);
    setIsChoiceModalOpen(true);
  };

  const isCurrentPlan = (code: string) => {
    if (!currentPlanCode) {
      return code === 'starter';
    }
    return currentPlanCode.toLowerCase() === code.toLowerCase();
  };

  const getPriceDisplay = (plan: TenantPlanInfo) => {
    const monthly = Number(plan.price_monthly);
    const yearly = Number(plan.price_yearly);
    if (monthly === 0 && yearly === 0) {
      return {
        amount: 'Free',
        period: '',
      };
    }
    if (billingCycle === 'YEARLY') {
      return {
        amount: `${yearly.toLocaleString()} ${plan.currency}`,
        period: '/ year',
      };
    }
    return {
      amount: `${monthly.toLocaleString()} ${plan.currency}`,
      period: '/ month',
    };
  };

  return (
    <div className="space-y-10 pb-16">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border/60 pb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Badge variant="outline" className="text-xs uppercase tracking-wider font-semibold">
              Commercial Tier & Quotas
            </Badge>
            {isTrialActive && currentPlanCode !== 'starter' && (
              <Badge className="bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30 text-xs">
                {daysRemainingInTrial !== null
                  ? `Trial Active (${daysRemainingInTrial} days left)`
                  : 'Trial Active'}
              </Badge>
            )}
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-foreground">
            Subscription & Plans
          </h1>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            Upgrade your PulseDesk tier to expand agent capacity, unlock custom SLA policies,
            automated escalations, and dedicated enterprise support.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right hidden sm:block">
            <span className="text-xs text-muted-foreground block">Active Organization</span>
            <OrganizationBrand
              organizationId={currentOrganization.id}
              organizationName={currentOrganization.name}
              size="sm"
              nameClassName="text-sm font-semibold text-foreground"
            />
          </div>
        </div>
      </div>

      {/* Billing Cycle Segmented Pill Toggle */}
      <div className="flex flex-col items-center justify-center space-y-3">
        <div className="inline-flex items-center p-1.5 rounded-full bg-muted/80 border border-border/80 shadow-inner">
          <button
            type="button"
            onClick={() => setBillingCycle('MONTHLY')}
            className={cn(
              'px-6 py-2 rounded-full text-xs font-semibold transition-all duration-150',
              billingCycle === 'MONTHLY'
                ? 'bg-foreground text-background shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle('YEARLY')}
            className={cn(
              'px-6 py-2 rounded-full text-xs font-semibold transition-all duration-150 flex items-center gap-1.5',
              billingCycle === 'YEARLY'
                ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <span>Annually</span>
            <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-full bg-emerald-950/20 dark:bg-black/20 text-white dark:text-slate-950">
              Save 17%
            </span>
          </button>
        </div>
        <p className="text-xs text-muted-foreground text-center">
          Save up to 17% on yearly subscriptions. Includes immediate activation and invoice generation.
        </p>
      </div>

      {/* =========================================================================
          Desktop Feature Comparison Layout (Modeled after user's reference image)
          ========================================================================= */}
      <div className="hidden lg:block">
        <div className="grid grid-cols-4 gap-6 items-stretch">
          {/* Column 1: Feature Comparison Header & Description */}
          <div className="flex flex-col justify-between pt-12 pr-4">
            <div>
              <h2 className="text-3xl font-extrabold text-foreground leading-tight">
                Feature
                <br />
                comparison
              </h2>
              <p className="text-sm text-muted-foreground mt-4 leading-relaxed">
                Everything you need to deliver high-availability incident response, automated
                escalations, and SLA enforcement.
              </p>
            </div>

            {/* Feature Label Rows for Alignment */}
            <div className="space-y-8 mt-12 pt-8 border-t border-border/60">
              {COMPARISON_FEATURES.map((feature) => (
                <div key={feature.key} className="h-10 flex flex-col justify-center">
                  <span className="text-xs font-bold text-foreground tracking-tight">
                    {feature.label}
                  </span>
                  <span className="text-[11px] text-muted-foreground truncate" title={feature.description}>
                    {feature.description}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Column 2: Starter Plan (Default Signup / Current) */}
          <div
            className={cn(
              'rounded-3xl p-6 flex flex-col justify-between border transition-all duration-200 shadow-sm relative',
              isCurrentPlan(starterPlan.code)
                ? 'bg-emerald-500/5 dark:bg-emerald-950/20 border-emerald-500/40 ring-1 ring-emerald-500/20'
                : 'bg-card border-border/80'
            )}
          >
            {/* Top Badge */}
            <div className="h-7 flex items-center justify-center">
              {isCurrentPlan(starterPlan.code) ? (
                <span className="inline-flex items-center px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-widest bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm">
                  CURRENT SUBSCRIPTION
                </span>
              ) : (
                <span className="inline-flex items-center px-3 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider text-muted-foreground bg-muted/60">
                  DEFAULT SIGNUP
                </span>
              )}
            </div>

            {/* Card Header Content */}
            <div className="text-center mt-5 mb-6">
              <h3 className="text-2xl font-bold text-foreground">
                {starterPlan.name.replace(' Plan', '')}
              </h3>
              <div className="mt-3 flex items-baseline justify-center gap-1">
                <span className="text-3xl font-extrabold text-foreground">
                  {getPriceDisplay(starterPlan).amount}
                </span>
                <span className="text-xs text-muted-foreground">
                  {getPriceDisplay(starterPlan).period}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-3 h-10 px-2 line-clamp-2">
                {starterPlan.description}
              </p>

              {/* Action Button */}
              <div className="mt-6">
                {isCurrentPlan(starterPlan.code) ? (
                  <button
                    type="button"
                    disabled
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-sm cursor-default"
                  >
                    <span>Current subscription</span>
                    <Check className="w-4 h-4 stroke-[2.5]" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold bg-muted text-muted-foreground shadow-sm cursor-default"
                  >
                    <span>Default Free Plan</span>
                  </button>
                )}
              </div>
            </div>

            {/* Feature Values Matrix */}
            <div className="space-y-8 pt-8 border-t border-border/50">
              {COMPARISON_FEATURES.map((feature) => (
                <div key={feature.key} className="h-10 flex items-center justify-center">
                  {feature.starter.type === 'bool' ? (
                    feature.starter.value ? (
                      <div className="w-8 h-8 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-2xs">
                        <Check className="w-4 h-4 stroke-[2.5]" />
                      </div>
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-muted/60 text-muted-foreground flex items-center justify-center">
                        <X className="w-4 h-4 stroke-[2]" />
                      </div>
                    )
                  ) : (
                    <span className="text-xs font-semibold text-foreground px-2 py-1 rounded bg-muted/40">
                      {String(feature.starter.value)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Column 3: Professional Plan (Recommended) */}
          <div
            className={cn(
              'rounded-3xl p-6 flex flex-col justify-between border-2 transition-all duration-200 relative shadow-md',
              isCurrentPlan(professionalPlan.code)
                ? 'bg-emerald-500/5 dark:bg-emerald-950/20 border-emerald-500 ring-2 ring-emerald-500/30'
                : 'bg-card border-slate-900 dark:border-emerald-500/80 ring-1 ring-slate-900/10 dark:ring-emerald-500/30'
            )}
          >
            {/* Top Badge */}
            <div className="h-7 flex items-center justify-center">
              {isCurrentPlan(professionalPlan.code) ? (
                <span className="inline-flex items-center px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-widest bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm">
                  CURRENT SUBSCRIPTION
                </span>
              ) : (
                <span className="inline-flex items-center px-3.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-widest bg-emerald-600 text-white shadow-sm">
                  RECOMMENDED
                </span>
              )}
            </div>

            {/* Card Header Content */}
            <div className="text-center mt-5 mb-6">
              <h3 className="text-2xl font-bold text-foreground">
                {professionalPlan.name.replace(' Plan', '')}
              </h3>
              <div className="mt-3 flex items-baseline justify-center gap-1">
                <span className="text-3xl font-extrabold text-foreground">
                  {getPriceDisplay(professionalPlan).amount}
                </span>
                <span className="text-xs text-muted-foreground">
                  {getPriceDisplay(professionalPlan).period}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-3 h-10 px-2 line-clamp-2">
                {professionalPlan.description}
              </p>

              {/* Action Button */}
              <div className="mt-6">
                {isCurrentPlan(professionalPlan.code) ? (
                  <button
                    type="button"
                    disabled
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-sm cursor-default"
                  >
                    <span>Current subscription</span>
                    <Check className="w-4 h-4 stroke-[2.5]" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleOpenUpgrade(professionalPlan)}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors shadow-sm"
                  >
                    <span>Upgrade</span>
                    <ArrowUpRight className="w-4 h-4 stroke-[2.5]" />
                  </button>
                )}
              </div>
            </div>

            {/* Feature Values Matrix */}
            <div className="space-y-8 pt-8 border-t border-border/50">
              {COMPARISON_FEATURES.map((feature) => (
                <div key={feature.key} className="h-10 flex items-center justify-center">
                  {feature.professional.type === 'bool' ? (
                    feature.professional.value ? (
                      <div className="w-8 h-8 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-2xs">
                        <Check className="w-4 h-4 stroke-[2.5]" />
                      </div>
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-muted/60 text-muted-foreground flex items-center justify-center">
                        <X className="w-4 h-4 stroke-[2]" />
                      </div>
                    )
                  ) : (
                    <span className="text-xs font-semibold text-foreground px-2 py-1 rounded bg-muted/40">
                      {String(feature.professional.value)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Column 4: Enterprise Plan */}
          <div
            className={cn(
              'rounded-3xl p-6 flex flex-col justify-between border transition-all duration-200 shadow-sm relative',
              isCurrentPlan(enterprisePlan.code)
                ? 'bg-emerald-500/5 dark:bg-emerald-950/20 border-emerald-500/40 ring-1 ring-emerald-500/20'
                : 'bg-card border-border/80'
            )}
          >
            {/* Top Badge */}
            <div className="h-7 flex items-center justify-center">
              {isCurrentPlan(enterprisePlan.code) ? (
                <span className="inline-flex items-center px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-widest bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm">
                  CURRENT SUBSCRIPTION
                </span>
              ) : (
                <span className="inline-flex items-center px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider text-muted-foreground bg-muted/60">
                  SCALE & ENTERPRISE
                </span>
              )}
            </div>

            {/* Card Header Content */}
            <div className="text-center mt-5 mb-6">
              <h3 className="text-2xl font-bold text-foreground">
                {enterprisePlan.name.replace(' Plan', '')}
              </h3>
              <div className="mt-3 flex items-baseline justify-center gap-1">
                <span className="text-3xl font-extrabold text-foreground">
                  {getPriceDisplay(enterprisePlan).amount}
                </span>
                <span className="text-xs text-muted-foreground">
                  {getPriceDisplay(enterprisePlan).period}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-3 h-10 px-2 line-clamp-2">
                {enterprisePlan.description}
              </p>

              {/* Action Button */}
              <div className="mt-6">
                {isCurrentPlan(enterprisePlan.code) ? (
                  <button
                    type="button"
                    disabled
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-sm cursor-default"
                  >
                    <span>Current subscription</span>
                    <Check className="w-4 h-4 stroke-[2.5]" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleOpenUpgrade(enterprisePlan)}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 transition-colors shadow-sm"
                  >
                    <span>Upgrade</span>
                    <ArrowUpRight className="w-4 h-4 stroke-[2.5]" />
                  </button>
                )}
              </div>
            </div>

            {/* Feature Values Matrix */}
            <div className="space-y-8 pt-8 border-t border-border/50">
              {COMPARISON_FEATURES.map((feature) => (
                <div key={feature.key} className="h-10 flex items-center justify-center">
                  {feature.enterprise.type === 'bool' ? (
                    feature.enterprise.value ? (
                      <div className="w-8 h-8 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-2xs">
                        <Check className="w-4 h-4 stroke-[2.5]" />
                      </div>
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-muted/60 text-muted-foreground flex items-center justify-center">
                        <X className="w-4 h-4 stroke-[2]" />
                      </div>
                    )
                  ) : (
                    <span className="text-xs font-semibold text-foreground px-2 py-1 rounded bg-muted/40">
                      {String(feature.enterprise.value)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* =========================================================================
          Mobile / Tablet Stacked Cards Layout (< lg)
          ========================================================================= */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:hidden">
        {[starterPlan, professionalPlan, enterprisePlan].map((plan) => {
          const isCurrent = isCurrentPlan(plan.code);
          const isRec = plan.code === 'professional';
          const priceObj = getPriceDisplay(plan);

          return (
            <div
              key={plan.id}
              className={cn(
                'rounded-3xl p-6 border flex flex-col justify-between space-y-6',
                isCurrent
                  ? 'bg-emerald-500/5 dark:bg-emerald-950/20 border-emerald-500/40 ring-1 ring-emerald-500/20'
                  : isRec
                  ? 'bg-card border-slate-900 dark:border-emerald-500 shadow-md ring-1 ring-slate-900/10'
                  : 'bg-card border-border/80'
              )}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-xl font-bold text-foreground">{plan.name}</h3>
                  {isCurrent ? (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-900 text-white dark:bg-white dark:text-slate-900">
                      CURRENT
                    </span>
                  ) : isRec ? (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white">
                      RECOMMENDED
                    </span>
                  ) : null}
                </div>

                <div className="mt-4 flex items-baseline gap-1">
                  <span className="text-3xl font-extrabold text-foreground">
                    {priceObj.amount}
                  </span>
                  <span className="text-xs text-muted-foreground">{priceObj.period}</span>
                </div>
                <p className="text-xs text-muted-foreground mt-2">{plan.description}</p>
              </div>

              {/* Action Button */}
              <div>
                {isCurrent ? (
                  <button
                    type="button"
                    disabled
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                  >
                    <span>Current subscription</span>
                    <Check className="w-4 h-4 stroke-[2.5]" />
                  </button>
                ) : (Number(plan.price_monthly) === 0 && Number(plan.price_yearly) === 0) || plan.code === 'starter' ? (
                  <button
                    type="button"
                    disabled
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold bg-muted text-muted-foreground cursor-default shadow-sm"
                  >
                    <span>Default Free Plan</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleOpenUpgrade(plan)}
                    className={cn(
                      'w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold text-white shadow-sm',
                      isRec ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900'
                    )}
                  >
                    <span>Upgrade</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Feature Checklist */}
              <div className="space-y-3 pt-4 border-t border-border/60 text-xs">
                {COMPARISON_FEATURES.map((feature) => {
                  const val =
                    plan.code === 'starter'
                      ? feature.starter
                      : plan.code === 'professional'
                      ? feature.professional
                      : feature.enterprise;

                  return (
                    <div key={feature.key} className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">{feature.label}</span>
                      {val.type === 'bool' ? (
                        val.value ? (
                          <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                        ) : (
                          <X className="w-4 h-4 text-muted-foreground/50 shrink-0" />
                        )
                      ) : (
                        <span className="font-semibold text-foreground text-[11px]">
                          {String(val.value)}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* =========================================================================
          Current Subscription Quota & Entitlement Status Banner
          ========================================================================= */}
      <Card className="border border-border/70 shadow-sm overflow-hidden">
        <CardHeader className="bg-muted/20 border-b border-border/60 pb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-primary/10 text-primary">
                <Gauge className="w-5 h-5" />
              </div>
              <div>
                <CardTitle className="text-base font-bold text-foreground">
                  Active Subscription & Quota Usage
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  Current organizational seat utilization and operational capacity limits.
                </p>
              </div>
            </div>
            <Badge variant="outline" className="font-mono text-xs">
              {currentPlanName || 'Starter'}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="pt-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl border border-border/60 bg-card">
              <span className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1">
                <Users className="w-4 h-4 text-primary" /> Active Responder Seats
              </span>
              <div className="text-xl font-extrabold text-foreground">
                {currentSeats} / {isUnlimitedSeats ? '∞ Unlimited' : maxSeats}
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {isUnlimitedSeats
                  ? 'Uncapped responder accounts'
                  : `${Math.max(0, maxSeats - currentSeats)} seat(s) remaining`}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-border/60 bg-card">
              <span className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1">
                <Layers className="w-4 h-4 text-primary" /> Department Support Teams
              </span>
              <div className="text-xl font-extrabold text-foreground">
                {entitlements?.teams?.is_unlimited ? '∞ Unlimited' : `${entitlements?.teams?.limit || 1} Allowed`}
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Multi-department routing & escalation queues
              </p>
            </div>

            <div className="p-4 rounded-xl border border-border/60 bg-card">
              <span className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1">
                <Calendar className="w-4 h-4 text-primary" /> Billing Renewal / Status
              </span>
              <div className="text-xl font-extrabold text-foreground flex items-center gap-2">
                <span>{subscriptionStatus || 'Active (Self-Serve)'}</span>
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {isTrialActive
                  ? `Trial concludes in ${daysRemainingInTrial} day(s)`
                  : 'Commercial subscription tier'}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* =========================================================================
          Billing & Payment History Section
          ========================================================================= */}
      <div>
        <div className="mb-4">
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Billing & Transaction History
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Audit trail of platform subscription charges, bank transfer verifications, and formal receipts.
          </p>
        </div>
        <BillingHistoryCard organizationId={orgId} organizationName={currentOrganization?.name} />
      </div>

      {/* =========================================================================
          Step 1: Payment Method Choice Modal (Chapa vs Bank Transfer)
          ========================================================================= */}
      {targetPlan && Number(targetPlan.price_monthly) > 0 && (
        <PaymentMethodChoiceModal
          isOpen={isChoiceModalOpen}
          onClose={() => setIsChoiceModalOpen(false)}
          plan={targetPlan}
          billingCycle={billingCycle}
          onSelectChapa={() => {
            setIsChoiceModalOpen(false);
            setIsChapaModalOpen(true);
          }}
          onSelectManual={() => {
            setIsChoiceModalOpen(false);
            setIsManualModalOpen(true);
          }}
        />
      )}

      {/* =========================================================================
          Step 2A: Chapa Hosted Online Checkout Modal
          ========================================================================= */}
      {targetPlan && Number(targetPlan.price_monthly) > 0 && (
        <ChapaCheckoutModal
          isOpen={isChapaModalOpen}
          onClose={() => setIsChapaModalOpen(false)}
          organizationId={orgId}
          plan={targetPlan}
          initialBillingCycle={billingCycle}
        />
      )}

      {/* =========================================================================
          Step 2B: Manual Bank Transfer / Telebirr Receipt Modal
          ========================================================================= */}
      {targetPlan && Number(targetPlan.price_monthly) > 0 && (
        <ManualPaymentModal
          isOpen={isManualModalOpen}
          onClose={() => setIsManualModalOpen(false)}
          organizationId={orgId}
          plan={targetPlan}
          initialBillingCycle={billingCycle}
        />
      )}
    </div>
  );
}
