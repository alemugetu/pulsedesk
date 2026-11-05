/**
 * SubscriptionEntitlementsCard component.
 * Displays current subscription plan tier, seat quota utilization, trial countdown,
 * and feature entitlements in the organization settings page.
 * Startup Capability 03 — Phase 03C.
 */

import {
  Sparkles,
  Users,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  Zap,
  CreditCard,
  Building2,
} from 'lucide-react';
import { useState } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { useTenantSubscription } from '../../subscriptions';
import type { TenantPlanInfo } from '../../subscriptions/types/tenantSubscription';
import { ChapaCheckoutModal, ManualPaymentModal, useAvailablePlans } from '../../billing';
import { cn } from '../../../utils/cn';

interface SubscriptionEntitlementsCardProps {
  organizationId: string;
  className?: string;
}

export function SubscriptionEntitlementsCard({
  organizationId,
  className,
}: SubscriptionEntitlementsCardProps) {
  const {
    entitlements,
    isLoading,
    error,
    isSeatLimitReached,
    currentSeats,
    maxSeats,
    isUnlimitedSeats,
    daysRemainingInTrial,
  } = useTenantSubscription(organizationId);

  const { data: availablePlans = [] } = useAvailablePlans(organizationId);

  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isManualPaymentOpen, setIsManualPaymentOpen] = useState(false);
  const [selectedTargetPlan, setSelectedTargetPlan] = useState<TenantPlanInfo | null>(null);

  if (isLoading) {
    return (
      <Card className={cn('animate-pulse', className)}>
        <CardHeader>
          <div className="h-6 w-48 bg-muted rounded" />
          <div className="h-4 w-72 bg-muted rounded mt-2" />
        </CardHeader>
        <CardContent>
          <div className="h-24 bg-muted/50 rounded-lg" />
        </CardContent>
      </Card>
    );
  }

  if (error || !entitlements) {
    return null;
  }

  const plan = entitlements.plan;
  const subscription = entitlements.subscription;
  const seats = entitlements.seats;
  const features = entitlements.features;

  const seatPercent = isUnlimitedSeats
    ? 0
    : Math.min(100, Math.round((currentSeats / Math.max(1, maxSeats)) * 100));

  const getStatusBadge = () => {
    const isStarter =
      (plan?.code || '').toLowerCase() === 'starter' || Number(plan?.price_monthly) === 0;
    if (isStarter) {
      return (
        <Badge className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20">
          Free Tier (Active)
        </Badge>
      );
    }
    if (!subscription) {
      return <Badge variant="outline">Standard Tier</Badge>;
    }
    switch (subscription.status) {
      case 'ACTIVE':
        return <Badge className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20">Active Subscription</Badge>;
      case 'TRIALING':
        return (
          <Badge className="bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20 flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {daysRemainingInTrial !== null
              ? `Trial (${daysRemainingInTrial}d left)`
              : 'Trial Active'}
          </Badge>
        );
      case 'PAST_DUE':
        return <Badge className="bg-amber-500/10 text-amber-600 border-amber-500/20">Past Due</Badge>;
      case 'CANCELED':
      case 'EXPIRED':
        return <Badge variant="destructive">{subscription.status}</Badge>;
      default:
        return <Badge variant="outline">{subscription.status}</Badge>;
    }
  };

  const featureItems = [
    {
      key: 'custom_sla',
      label: 'Custom SLA Policies',
      desc: 'Define custom response & resolution targets',
      enabled: Boolean(features.custom_sla),
    },
    {
      key: 'export_reports',
      label: 'Report Exports',
      desc: 'Download CSV and PDF operational analytics',
      enabled: Boolean(features.export_reports),
    },
    {
      key: 'api_access',
      label: 'REST API Access',
      desc: 'Programmatic webhook & automation integration',
      enabled: Boolean(features.api_access),
    },
    {
      key: 'priority_support',
      label: 'Priority Support',
      desc: '24/7 dedicated enterprise response SLA',
      enabled: Boolean(features.priority_support),
    },
  ];

  const paidPlans = availablePlans.filter((p) => Number(p.price_monthly) > 0);
  const activeCheckoutPlan =
    (selectedTargetPlan && Number(selectedTargetPlan.price_monthly) > 0
      ? selectedTargetPlan
      : null) ||
    (plan && Number(plan.price_monthly) > 0 ? plan : paidPlans[0]) ||
    null;

  return (
    <Card className={cn('overflow-hidden border border-border/80 shadow-sm', className)}>
      <CardHeader className="bg-muted/30 pb-4 border-b border-border/60">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-xl font-bold tracking-tight">
                Plan & Subscription Entitlements
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                Current organization tier quotas, seat capacity, and active feature capabilities.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {getStatusBadge()}
            {plan && Number(plan.price_monthly) > 0 ? (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSelectedTargetPlan(plan);
                    setIsManualPaymentOpen(true);
                  }}
                  className="gap-1.5 text-xs text-primary border-primary/30 hover:bg-primary/10"
                >
                  <Building2 className="w-3.5 h-3.5" />
                  Bank Transfer
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSelectedTargetPlan(plan);
                    setIsCheckoutOpen(true);
                  }}
                  className="gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  Pay with Chapa
                </Button>
              </>
            ) : (
              <Button
                asChild
                size="sm"
                variant="outline"
                className="gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10 font-semibold"
              >
                <a href="/subscription">
                  <Zap className="w-3.5 h-3.5" />
                  Upgrade Plan
                </a>
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-6 space-y-6">
        {/* Tier Overview Banner */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 rounded-xl bg-card border border-border/60">
          <div>
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Current Tier
            </span>
            <div className="mt-1 flex items-center gap-2">
              <h3 className="text-lg font-bold text-foreground">
                {plan ? plan.name : 'Starter Plan'}
              </h3>
              {plan?.code && (
                <span className="text-xs px-2 py-0.5 rounded bg-muted text-muted-foreground font-mono">
                  {plan.code}
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {plan?.description || 'Essential incident operations for your support organization.'}
            </p>
          </div>

          <div>
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Pricing & Cycle
            </span>
            <div className="mt-1">
              <div className="text-lg font-bold text-foreground">
                {plan && Number(plan.price_monthly) > 0
                  ? `${plan.price_monthly} ${plan.currency} / mo`
                  : 'Free Tier'}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {subscription
                  ? `Billed ${subscription.billing_cycle.toLowerCase()}`
                  : 'Self-serve tier'}
              </p>
            </div>
          </div>

          <div>
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Effective Period
            </span>
            <div className="mt-1">
              <div className="text-sm font-bold text-foreground">
                {subscription?.current_period_end
                  ? new Date(subscription.current_period_end).toLocaleDateString(undefined, {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    })
                  : 'Active Term'}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {subscription?.current_period_start && subscription?.current_period_end
                  ? `Cycle: ${new Date(subscription.current_period_start).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                    })} – ${new Date(subscription.current_period_end).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                    })}`
                  : subscription?.is_trial_active
                  ? 'Active trial period'
                  : 'Continuous access'}
              </p>
            </div>
          </div>

          <div>
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Seat Quota
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-lg font-bold text-foreground">
                {currentSeats}
              </span>
              <span className="text-sm text-muted-foreground">
                / {isUnlimitedSeats ? 'Unlimited' : `${maxSeats} seats`}
              </span>
            </div>
            {isSeatLimitReached && (
              <span className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400 font-medium mt-1">
                <AlertTriangle className="h-3 w-3" /> Seat limit reached
              </span>
            )}
          </div>
        </div>

        {/* Seat Capacity Bar */}
        {!isUnlimitedSeats && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-medium">
              <span className="flex items-center gap-1.5 text-foreground">
                <Users className="h-4 w-4 text-muted-foreground" />
                Team Seat Utilization
              </span>
              <span className="text-muted-foreground">
                {seats.remaining !== null
                  ? `${seats.remaining} seat${seats.remaining === 1 ? '' : 's'} available`
                  : '0 available'}
              </span>
            </div>
            <div className="w-full bg-muted rounded-full h-2.5 overflow-hidden">
              <div
                className={cn(
                  'h-2.5 rounded-full transition-all duration-500',
                  seatPercent >= 100
                    ? 'bg-amber-500'
                    : seatPercent >= 80
                    ? 'bg-yellow-500'
                    : 'bg-primary'
                )}
                style={{ width: `${seatPercent}%` }}
              />
            </div>
          </div>
        )}

        {/* Feature Entitlements Matrix */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <h4 className="text-sm font-semibold text-foreground">
              Feature Entitlements
            </h4>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {featureItems.map((item) => (
              <div
                key={item.key}
                className={cn(
                  'flex items-start gap-3 p-3 rounded-lg border text-sm transition-colors',
                  item.enabled
                    ? 'bg-card border-border/70'
                    : 'bg-muted/30 border-dashed border-border/50 opacity-75'
                )}
              >
                {item.enabled ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 mt-0.5 shrink-0" />
                ) : (
                  <XCircle className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                )}
                <div>
                  <div className="font-medium text-foreground flex items-center gap-1.5">
                    {item.label}
                    {!item.enabled && (
                      <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.2 rounded bg-muted text-muted-foreground font-semibold">
                        Upgrade
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {item.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </CardContent>

      {/* Chapa Online Checkout Modal */}
      {activeCheckoutPlan && Number(activeCheckoutPlan.price_monthly) > 0 && (
        <ChapaCheckoutModal
          isOpen={isCheckoutOpen}
          onClose={() => setIsCheckoutOpen(false)}
          organizationId={organizationId}
          plan={activeCheckoutPlan}
        />
      )}

      {/* Manual Bank Transfer / Telebirr Modal */}
      {activeCheckoutPlan && Number(activeCheckoutPlan.price_monthly) > 0 && (
        <ManualPaymentModal
          isOpen={isManualPaymentOpen}
          onClose={() => setIsManualPaymentOpen(false)}
          organizationId={organizationId}
          plan={activeCheckoutPlan}
        />
      )}
    </Card>
  );
}
