/**
 * Modal dialog for organization status transitions (Suspend, Reactivate, Archive).
 * Phase 01B - Platform Organization Control & Management.
 */

import { useState } from 'react';
import { AlertTriangle, Archive, ArchiveRestore, PauseCircle, PlayCircle, X } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';

interface StatusTransitionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
  organizationName: string;
  actionType: 'suspend' | 'reactivate' | 'archive' | 'unarchive';
  isLoading?: boolean;
}

export function StatusTransitionModal({
  isOpen,
  onClose,
  onConfirm,
  organizationName,
  actionType,
  isLoading = false,
}: StatusTransitionModalProps) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const config = {
    suspend: {
      title: 'Suspend Organization',
      icon: <PauseCircle className="w-6 h-6 text-amber-500" />,
      description: `Suspending "${organizationName}" will immediately block all tenant users from accessing tickets, incidents, and organization resources. Platform administrators retain oversight.`,
      confirmButtonText: 'Confirm Suspension',
      confirmButtonClass: 'bg-amber-600 hover:bg-amber-700 text-white',
      reasonPlaceholder: 'Reason for suspension (e.g. Non-payment, TOS violation)',
      requireReason: false,
    },
    reactivate: {
      title: 'Reactivate Organization',
      icon: <PlayCircle className="w-6 h-6 text-emerald-500" />,
      description: `Reactivating "${organizationName}" will immediately restore normal access for all active organization members.`,
      confirmButtonText: 'Confirm Reactivation',
      confirmButtonClass: 'bg-emerald-600 hover:bg-emerald-700 text-white',
      reasonPlaceholder: 'Reason for reactivation (e.g. Account balance resolved)',
      requireReason: false,
    },
    archive: {
      title: 'Archive Organization',
      icon: <Archive className="w-6 h-6 text-rose-500" />,
      description: `Archiving "${organizationName}" marks it as permanently archived and read-only. This action should only be performed when offboarding a tenant.`,
      confirmButtonText: 'Confirm Archive',
      confirmButtonClass: 'bg-rose-600 hover:bg-rose-700 text-white',
      reasonPlaceholder: 'Reason for archiving (e.g. Contract ended, customer churn)',
      requireReason: false,
    },
    unarchive: {
      title: 'Restore Organization from Archive',
      icon: <ArchiveRestore className="w-6 h-6 text-sky-500" />,
      description: `Restoring "${organizationName}" from archive will return it to Active status and immediately restore access for all active organization members.`,
      confirmButtonText: 'Confirm Restore',
      confirmButtonClass: 'bg-sky-600 hover:bg-sky-700 text-white',
      reasonPlaceholder: 'Reason for restoring (e.g. Contract renewed, accidental archive)',
      requireReason: false,
    },
  }[actionType];


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError(null);
      await onConfirm(reason);
      setReason('');
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to execute status transition.'
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-background/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="relative w-full max-w-md rounded-xl border border-border bg-card text-card-foreground shadow-2xl p-4 sm:p-6 my-auto">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
          disabled={isLoading}
          aria-label="Close dialog"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center space-x-3 mb-4">
          <div className="p-2.5 rounded-lg bg-muted border border-border">
            {config.icon}
          </div>
          <h3 className="text-lg font-semibold text-foreground">{config.title}</h3>
        </div>

        <p className="text-sm text-muted-foreground mb-5 leading-relaxed">
          {config.description}
        </p>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="transition-reason"
              className="block text-xs font-medium text-foreground mb-1.5 cursor-pointer select-none hover:text-primary transition-colors"
            >
              Reason / Audit Notes (Optional)
            </label>
            <Input
              id="transition-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={config.reasonPlaceholder}
              disabled={isLoading}
              className="border-border hover:border-primary/60 focus:border-primary transition-all cursor-text shadow-2xs"
            />
          </div>

          <div className="flex items-center justify-end space-x-3 pt-3 border-t border-border">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isLoading}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isLoading}
              className={config.confirmButtonClass}
            >
              {isLoading ? 'Processing...' : config.confirmButtonText}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
