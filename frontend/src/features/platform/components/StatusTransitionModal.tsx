/**
 * Modal dialog for organization status transitions (Suspend, Reactivate, Archive).
 * Phase 01B - Platform Organization Control & Management.
 */

import { useState } from 'react';
import { AlertTriangle, Archive, PauseCircle, PlayCircle, X } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';

interface StatusTransitionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
  organizationName: string;
  actionType: 'suspend' | 'reactivate' | 'archive';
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
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-6 shadow-2xl relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-200 transition-colors"
          disabled={isLoading}
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center space-x-3 mb-4">
          <div className="p-2.5 rounded-lg bg-slate-800 border border-slate-700">
            {config.icon}
          </div>
          <h3 className="text-lg font-semibold text-white">{config.title}</h3>
        </div>

        <p className="text-sm text-slate-300 mb-5 leading-relaxed">
          {config.description}
        </p>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-300 text-xs flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Reason / Audit Notes (Optional)
            </label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={config.reasonPlaceholder}
              disabled={isLoading}
              className="bg-slate-950 border-slate-800 text-white placeholder-slate-500 text-sm focus:border-indigo-500"
            />
          </div>

          <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-800">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isLoading}
              className="border-slate-700 text-slate-300 hover:bg-slate-800"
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
