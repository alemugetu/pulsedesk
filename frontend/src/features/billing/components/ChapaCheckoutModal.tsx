/**
 * Chapa Online Checkout Modal.
 * Startup Capability 04 — Phase 04B: Chapa Integration.
 */

import { AlertCircle, CheckCircle2, CreditCard, ExternalLink, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { useInitializeChapaPayment } from '../hooks/useBilling';

interface PlanSummary {
  id: string;
  name: string;
  code: string;
  price_monthly: string | number;
  price_yearly: string | number;
  currency: string;
  description?: string;
}

interface ChapaCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  organizationId: string;
  plan: PlanSummary | null;
  initialBillingCycle?: 'MONTHLY' | 'YEARLY';
}

export function ChapaCheckoutModal({
  isOpen,
  onClose,
  organizationId,
  plan,
  initialBillingCycle = 'MONTHLY',
}: ChapaCheckoutModalProps) {
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>(initialBillingCycle);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const initMutation = useInitializeChapaPayment(organizationId);

  if (!isOpen || !plan) return null;

  const monthlyPrice = Number(plan.price_monthly);
  const yearlyPrice = Number(plan.price_yearly);
  const isFreePlan =
    (monthlyPrice === 0 && yearlyPrice === 0) || (plan.code || '').toLowerCase() === 'starter';
  const currentPrice = billingCycle === 'YEARLY' ? yearlyPrice : monthlyPrice;

  const handleCheckout = async () => {
    if (isFreePlan || currentPrice <= 0) {
      setErrorMsg('Free subscription plans are permanently active and do not require payment.');
      return;
    }
    setErrorMsg(null);
    try {
      const res = await initMutation.mutateAsync({
        plan_id: plan.id,
        billing_cycle: billingCycle,
        idempotency_key: `chapa-${organizationId}-${plan.id}-${Date.now()}`,
      });

      if (res.checkout_url) {
        // Redirect browser to Chapa hosted checkout gateway
        window.location.href = res.checkout_url;
      } else {
        setErrorMsg('Failed to receive checkout gateway URL from server.');
      }
    } catch (err: unknown) {
      const errorObj = err as { detail?: string; message?: string };
      setErrorMsg(errorObj?.detail || errorObj?.message || 'Unable to connect to payment gateway.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-md bg-card border border-border rounded-xl shadow-2xl overflow-hidden flex flex-col"
        role="dialog"
        aria-labelledby="chapa-checkout-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-card">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h3 id="chapa-checkout-title" className="text-lg font-bold text-foreground">
                Pay with Chapa
              </h3>
              <p className="text-xs text-muted-foreground">
                Instant card & Telebirr payment
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={initMutation.isPending}
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4">
          {/* Plan Summary Card */}
          <div className="p-4 rounded-xl bg-muted/40 border border-border space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">
                  Selected Tier
                </span>
                <h4 className="text-base font-bold text-foreground mt-0.5">
                  {plan.name}
                </h4>
              </div>
              <Badge variant="outline" className="font-mono text-xs uppercase">
                {plan.code}
              </Badge>
            </div>

            {/* Cycle Selector Toggle */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setBillingCycle('MONTHLY')}
                className={`p-2.5 rounded-lg border text-left transition-all ${
                  billingCycle === 'MONTHLY'
                    ? 'border-primary bg-primary/10 text-foreground ring-1 ring-primary'
                    : 'border-border/80 bg-card hover:bg-muted/50 text-muted-foreground'
                }`}
              >
                <div className="text-xs font-semibold">Monthly</div>
                <div className="text-sm font-bold mt-0.5 text-foreground">
                  {monthlyPrice.toLocaleString()} {plan.currency}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setBillingCycle('YEARLY')}
                className={`p-2.5 rounded-lg border text-left transition-all relative ${
                  billingCycle === 'YEARLY'
                    ? 'border-primary bg-primary/10 text-foreground ring-1 ring-primary'
                    : 'border-border/80 bg-card hover:bg-muted/50 text-muted-foreground'
                }`}
              >
                <span className="absolute -top-2 right-2 bg-emerald-500 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full uppercase">
                  Annual
                </span>
                <div className="text-xs font-semibold">Yearly</div>
                <div className="text-sm font-bold mt-0.5 text-foreground">
                  {yearlyPrice.toLocaleString()} {plan.currency}
                </div>
              </button>
            </div>

            {/* Order total */}
            <div className="pt-2 border-t border-border/60 flex items-center justify-between text-sm">
              <span className="text-muted-foreground font-medium">Billed Today</span>
              <span className="font-extrabold text-lg text-foreground">
                {currentPrice.toLocaleString()} {plan.currency}
              </span>
            </div>
          </div>

          {/* Gateway Trust Badge or Free Tier Notice */}
          {isFreePlan ? (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <div>
                <span className="font-semibold block">Starter Plan is Free</span>
                <span className="text-muted-foreground mt-0.5 block">
                  This tier is active by default and does not require payment or checkout.
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-800 dark:text-emerald-300">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                Transactions are encrypted and processed by Chapa. Supports Visa, Mastercard, and Telebirr.
              </span>
            </div>
          )}

          {/* Error Message if any */}
          {errorMsg && (
            <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>{errorMsg}</div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-4 border-t border-border bg-muted/10">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={initMutation.isPending}
          >
            {isFreePlan ? 'Close' : 'Cancel'}
          </Button>
          {isFreePlan ? (
            <Button
              disabled
              className="gap-1.5 bg-muted text-muted-foreground cursor-not-allowed"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Free Plan Active
            </Button>
          ) : (
            <Button
              onClick={handleCheckout}
              disabled={initMutation.isPending}
              className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {initMutation.isPending ? (
                'Redirecting to Chapa...'
              ) : (
                <>
                  Proceed to Checkout
                  <ExternalLink className="w-3.5 h-3.5" />
                </>
              )}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
