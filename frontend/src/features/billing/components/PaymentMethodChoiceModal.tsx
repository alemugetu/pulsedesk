/**
 * Payment Method Choice Modal.
 * Startup Capability 04: Upgrades & Checkout Routing.
 * Allows tenant users to choose between Instant Online Chapa Checkout
 * or Direct Ethiopian Bank Transfer / Telebirr with deposit receipt attachment.
 */

import {
  ArrowRight,
  Building2,
  CheckCircle2,
  CreditCard,
  PhoneCall,
  ShieldCheck,
  X,
  Zap,
} from 'lucide-react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import type { TenantPlanInfo } from '../../subscriptions/types/tenantSubscription';

interface PlanSummary {
  id: string;
  name: string;
  code: string;
  price_monthly: string | number;
  price_yearly: string | number;
  currency: string;
  description?: string;
}

interface PaymentMethodChoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  plan: TenantPlanInfo | PlanSummary | null;
  billingCycle: 'MONTHLY' | 'YEARLY';
  onSelectChapa: () => void;
  onSelectManual: () => void;
}

export function PaymentMethodChoiceModal({
  isOpen,
  onClose,
  plan,
  billingCycle,
  onSelectChapa,
  onSelectManual,
}: PaymentMethodChoiceModalProps) {
  if (!isOpen || !plan) return null;

  const monthlyPrice = Number(plan.price_monthly);
  const yearlyPrice = Number(plan.price_yearly);
  const isFreePlan =
    (monthlyPrice === 0 && yearlyPrice === 0) || (plan.code || '').toLowerCase() === 'starter';
  if (isFreePlan) return null;

  const price = billingCycle === 'YEARLY' ? yearlyPrice : monthlyPrice;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-xl bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-150"
        role="dialog"
        aria-labelledby="payment-choice-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-muted/20">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h3 id="payment-choice-title" className="text-lg font-bold text-foreground">
                Select Payment Method
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Upgrading to <span className="font-semibold text-foreground">{plan.name}</span> &bull;{' '}
                <span className="font-semibold text-foreground">
                  {price.toLocaleString()} {plan.currency}
                </span>{' '}
                per {billingCycle === 'YEARLY' ? 'year' : 'month'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Payment Channels Grid */}
        <div className="p-6 space-y-4">
          {/* Option 1: Chapa Online Payment */}
          <div className="p-5 rounded-2xl border-2 border-emerald-500/30 hover:border-emerald-500 bg-emerald-500/5 transition-all space-y-3.5 group relative">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <CreditCard className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-foreground">
                      Pay Online with Chapa
                    </h4>
                    <Badge className="bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px] font-bold uppercase tracking-wider">
                      Instant Activation
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Telebirr, CBE Birr, Visa / Mastercard hosted checkout gateway.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground pt-1">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>Immediate subscription activation</span>
              </div>
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>256-bit secure gateway</span>
              </div>
            </div>

            <Button
              type="button"
              className="w-full gap-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-sm"
              onClick={onSelectChapa}
            >
              <span>Proceed to Chapa Checkout</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>

          {/* Option 2: Direct Ethiopian Bank Transfer / Telebirr */}
          <div className="p-5 rounded-2xl border border-border/80 hover:border-primary/50 bg-card hover:bg-muted/10 transition-all space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-xl bg-primary/10 text-primary">
                  <Building2 className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-foreground">
                      Direct Ethiopian Bank Transfer & Telebirr
                    </h4>
                    <Badge variant="outline" className="text-[10px] uppercase font-semibold">
                      Slip Upload
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Deposit directly into Commercial Bank of Ethiopia (CBE), Awash, or Telebirr.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground pt-1">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />
                <span>Official bank account & instructions</span>
              </div>
              <div className="flex items-center gap-1.5">
                <PhoneCall className="w-3.5 h-3.5 text-primary shrink-0" />
                <span>Attach deposit receipt slip</span>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              className="w-full gap-2 text-xs font-semibold rounded-xl border-border hover:bg-muted"
              onClick={onSelectManual}
            >
              <span>Bank Transfer & Upload Receipt</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-muted/20 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
          <span>Need a customized corporate invoice or PO?</span>
          <Button variant="ghost" size="sm" onClick={onClose} className="h-7 text-xs">
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}
