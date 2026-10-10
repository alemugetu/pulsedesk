/**
 * Modal dialog for transitioning Plan operational status (Activate, Deactivate, Archive).
 * Startup Capability 03 — Phase 03B.
 */

import { useState } from 'react';
import { AlertTriangle, Archive, CheckCircle2, PauseCircle, X } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import type { Plan, PlanStatus } from '../types/subscriptions';

interface PlanStatusModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (status: PlanStatus) => Promise<void>;
  plan: Plan | null;
  targetStatus: PlanStatus;
  isLoading?: boolean;
}

export function PlanStatusModal({
  isOpen,
  onClose,
  onConfirm,
  plan,
  targetStatus,
  isLoading = false,
}: PlanStatusModalProps) {
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !plan) return null;

  const resolvedStatus =
    targetStatus || (plan.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE');

  const statusConfigs = {
    ACTIVE: {
      title: 'Activate Plan Tier',
      icon: <CheckCircle2 className="w-6 h-6 text-emerald-500" />,
      description: `Activating "${plan.name}" makes it operational and available for organization assignments and self-serve onboarding.`,
      confirmButtonText: 'Activate Plan',
      confirmButtonClass: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    },
    INACTIVE: {
      title: 'Deactivate Plan Tier',
      icon: <PauseCircle className="w-6 h-6 text-amber-500" />,
      description: `Deactivating "${plan.name}" hides it from self-serve onboarding and new signups. Existing ${plan.active_subscriptions_count || 0} subscribed organizations will remain unaffected.`,
      confirmButtonText: 'Deactivate Plan',
      confirmButtonClass: 'bg-amber-600 hover:bg-amber-700 text-white',
    },
    ARCHIVED: {
      title: 'Archive Plan Tier Permanently',
      icon: <Archive className="w-6 h-6 text-rose-500" />,
      description: `Archiving "${plan.name}" permanently retires it from service. Once archived, a plan cannot be reactivated. Ensure existing tenant subscribers are migrated beforehand.`,
      confirmButtonText: 'Archive Plan',
      confirmButtonClass: 'bg-rose-600 hover:bg-rose-700 text-white',
    },
  };

  const config =
    statusConfigs[resolvedStatus as keyof typeof statusConfigs] ||
    statusConfigs.ACTIVE;

  const handleConfirm = async () => {
    try {
      setError(null);
      await onConfirm(targetStatus);
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to transition plan status.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md bg-card border border-border rounded-xl shadow-2xl p-4 sm:p-6 text-foreground space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-full bg-muted">{config.icon}</div>
            <div>
              <h2 className="text-base font-bold">{config.title}</h2>
              <span className="text-xs font-mono text-muted-foreground">
                Code: {plan.code}
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-muted-foreground leading-relaxed">
          {config.description}
        </p>

        {targetStatus === 'ARCHIVED' && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Warning: This action cannot be reversed.</span>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end space-x-2 pt-2">
          <Button variant="outline" size="sm" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button
            size="sm"
            className={config.confirmButtonClass}
            onClick={handleConfirm}
            disabled={isLoading}
          >
            {isLoading ? 'Processing...' : config.confirmButtonText}
          </Button>
        </div>
      </div>
    </div>
  );
}
