/**
 * Modal dialog for Assigning or Changing an Organization's Subscription Plan Tier.
 * Startup Capability 03 — Phase 03B.
 */

import { useState } from 'react';
import { AlertCircle, CheckCircle, CreditCard, ShieldAlert, X } from 'lucide-react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { usePlatformPlans } from '../hooks/usePlatformPlans';
import type {
  AssignPlanPayload,
  BillingCycle,
  OrganizationSubscription,
  Plan,
} from '../types/subscriptions';

interface AssignPlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (payload: AssignPlanPayload) => Promise<void>;
  organizationId: string;
  organizationName: string;
  currentSubscription?: OrganizationSubscription | Partial<OrganizationSubscription> | null;
  isLoading?: boolean;
}

export function AssignPlanModal({
  isOpen,
  onClose,
  onConfirm,
  organizationName,
  currentSubscription,
  isLoading = false,
}: AssignPlanModalProps) {
  const { data: plans = [], isLoading: isPlansLoading } = usePlatformPlans({
    status: 'ACTIVE',
  });

  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('MONTHLY');
  const [trialDays, setTrialDays] = useState<number | undefined>(undefined);
  const [reason, setReason] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const currentMembersCount =
    currentSubscription?.seat_usage?.active_members_count || 0;

  const selectedPlan: Plan | undefined = plans.find((p) => p.id === selectedPlanId);

  // Check capacity overflow
  const isCapacityExceeded =
    selectedPlan &&
    selectedPlan.max_agents > 0 &&
    currentMembersCount > selectedPlan.max_agents;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlanId) {
      setError('Please select a target subscription plan tier.');
      return;
    }
    if (isCapacityExceeded) {
      setError(
        `Capacity violation: Organization currently has ${currentMembersCount} active members, which exceeds the ${selectedPlan.max_agents} seat limit of ${selectedPlan.name}.`
      );
      return;
    }

    try {
      setError(null);
      await onConfirm({
        plan_id: selectedPlanId,
        billing_cycle: billingCycle,
        trial_days: trialDays,
        reason: reason.trim(),
      });
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to assign plan tier.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg bg-card border border-border rounded-xl shadow-2xl p-4 sm:p-6 text-foreground space-y-4 sm:space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-border pb-3">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">Assign Subscription Plan</h2>
              <p className="text-xs text-muted-foreground">
                Target Organization: <span className="font-semibold text-foreground">{organizationName}</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Current Subscription Context */}
        <div className="p-3 rounded-lg bg-muted/40 border border-border flex items-center justify-between text-xs">
          <div>
            <span className="text-muted-foreground block text-[11px]">Current Plan</span>
            <span className="font-semibold text-foreground">
              {currentSubscription?.plan?.name || 'No Plan Assigned'}
            </span>
          </div>
          <div className="text-right">
            <span className="text-muted-foreground block text-[11px]">Active Members</span>
            <span className="font-semibold text-foreground">
              {currentMembersCount} seat{currentMembersCount === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* Plan Selection */}
          <div>
            <label className="block text-muted-foreground font-medium mb-1.5">
              Select Commercial Plan Tier <span className="text-destructive">*</span>
            </label>
            {isPlansLoading ? (
              <div className="py-4 text-center text-muted-foreground">Loading active plans...</div>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {plans.map((p) => {
                  const isSelected = selectedPlanId === p.id;
                  const isOverflow = p.max_agents > 0 && currentMembersCount > p.max_agents;

                  return (
                    <div
                      key={p.id}
                      onClick={() => setSelectedPlanId(p.id)}
                      className={`p-3 rounded-lg border transition-all cursor-pointer flex items-center justify-between ${
                        isSelected
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : 'border-border bg-card hover:bg-muted/30'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center space-x-2">
                          <span className="font-semibold text-foreground">{p.name}</span>
                          {p.is_default && (
                            <Badge variant="outline" className="text-[10px] py-0">
                              Default
                            </Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          {p.max_agents === 0 ? 'Unlimited seats' : `Up to ${p.max_agents} agent seats`} •{' '}
                          {p.price_monthly} {p.currency}/mo
                        </p>
                      </div>

                      <div className="flex items-center space-x-2">
                        {isOverflow && (
                          <Badge variant="destructive" className="text-[10px]">
                            Overflow ({currentMembersCount}/{p.max_agents})
                          </Badge>
                        )}
                        {isSelected && <CheckCircle className="w-4 h-4 text-primary" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Capacity warning alert */}
          {isCapacityExceeded && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-200 text-xs flex items-start space-x-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">Capacity Limit Exceeded</span>
                <p className="text-[11px] mt-0.5">
                  The organization has {currentMembersCount} active members, but {selectedPlan?.name} allows a maximum of {selectedPlan?.max_agents} agents. Reduce active seats before assigning this plan.
                </p>
              </div>
            </div>
          )}

          {/* Billing Cycle & Trial Days */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-muted-foreground font-medium mb-1">
                Billing Cycle
              </label>
              <select
                value={billingCycle}
                onChange={(e) => setBillingCycle(e.target.value as BillingCycle)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-input bg-background text-foreground"
              >
                <option value="MONTHLY">Monthly</option>
                <option value="YEARLY">Yearly (Annual)</option>
              </select>
            </div>
            <div>
              <label className="block text-muted-foreground font-medium mb-1">
                Custom Trial Days (Optional)
              </label>
              <Input
                type="number"
                min="0"
                value={trialDays ?? ''}
                onChange={(e) =>
                  setTrialDays(e.target.value === '' ? undefined : Number(e.target.value))
                }
                placeholder="Leave blank for plan default"
              />
            </div>
          </div>

          {/* Reason for Audit */}
          <div>
            <label className="block text-muted-foreground font-medium mb-1">
              Audit Reason (Optional)
            </label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Upgraded per enterprise contract amendment"
            />
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-end space-x-2 pt-2 border-t border-border">
            <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isLoading}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isLoading || !selectedPlanId || Boolean(isCapacityExceeded)}
            >
              {isLoading ? 'Assigning...' : 'Assign Plan'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
