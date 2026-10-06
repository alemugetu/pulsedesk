/**
 * Modal dialog for updating a platform administrator's role or status, or deactivating.
 * Phase 01C - Platform Administrator Management.
 */

import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Lock,
  Shield,
  ShieldAlert,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import {
  useDeactivatePlatformAdministrator,
  useUpdatePlatformAdministrator,
} from '../hooks/usePlatformAdministrators';
import type { PlatformAdministrator } from '../types/platform';

interface UpdateAdministratorModalProps {
  isOpen: boolean;
  admin: PlatformAdministrator | null;
  currentUserId?: string;
  onClose: () => void;
  onSuccess?: () => void;
}

export function UpdateAdministratorModal(props: UpdateAdministratorModalProps) {
  if (!props.isOpen || !props.admin) return null;
  return (
    <UpdateAdministratorDialog
      key={props.admin.id}
      {...props}
      admin={props.admin}
    />
  );
}

function UpdateAdministratorDialog({
  admin,
  currentUserId,
  onClose,
  onSuccess,
}: UpdateAdministratorModalProps & { admin: PlatformAdministrator }) {
  const [role, setRole] = useState<'STAFF' | 'SUPERUSER'>(
    admin.is_superuser ? 'SUPERUSER' : 'STAFF'
  );
  const [isActive, setIsActive] = useState(admin.is_active);
  const [deactivateReason, setDeactivateReason] = useState('');
  const [mode, setMode] = useState<'edit' | 'deactivate'>('edit');
  const [error, setError] = useState<string | null>(null);

  const updateMutation = useUpdatePlatformAdministrator();
  const deactivateMutation = useDeactivatePlatformAdministrator();

  const isSelf = Boolean(currentUserId && admin.id === currentUserId);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isSelf && role === 'STAFF' && admin.is_superuser) {
      setError('You cannot demote your own superuser account.');
      return;
    }

    if (isSelf && !isActive) {
      setError('You cannot deactivate your own account.');
      return;
    }

    try {
      await updateMutation.mutateAsync({
        id: admin.id,
        data: {
          is_superuser: role === 'SUPERUSER',
          is_staff: true,
          is_active: isActive,
        },
      });

      onSuccess?.();
      onClose();
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { detail?: string } } }).response?.data?.detail ||
            'Failed to update administrator.'
          : err instanceof Error
          ? err.message
          : 'Failed to update administrator.';
      setError(message);
    }
  };

  const handleDeactivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isSelf) {
      setError('You cannot deactivate your own account.');
      return;
    }

    try {
      await deactivateMutation.mutateAsync({
        id: admin.id,
        reason: deactivateReason.trim() || undefined,
      });

      onSuccess?.();
      onClose();
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { detail?: string } } }).response?.data?.detail ||
            'Failed to deactivate administrator.'
          : err instanceof Error
          ? err.message
          : 'Failed to deactivate administrator.';
      setError(message);
    }
  };

  const isPending = updateMutation.isPending || deactivateMutation.isPending;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-background/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="relative w-full max-w-lg rounded-xl border border-border bg-card text-card-foreground shadow-2xl p-4 sm:p-6 my-auto">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
          disabled={isPending}
          aria-label="Close dialog"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center space-x-3 mb-4">
          <div className={`p-2.5 rounded-lg border ${
            mode === 'edit'
              ? 'bg-primary/10 border-primary/20 text-primary'
              : 'bg-rose-500/10 border-rose-500/20 text-rose-500'
          }`}>
            {mode === 'edit' ? <Shield className="w-6 h-6" /> : <UserX className="w-6 h-6" />}
          </div>
          <div>
            <h3 className="text-lg font-semibold text-foreground">
              {mode === 'edit' ? 'Manage Administrator' : 'Deactivate Administrator'}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">{admin.email}</p>
          </div>
        </div>

        {/* Self-Demotion Alert */}
        {isSelf && (
          <div className="mb-4 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-xs flex items-center space-x-2.5">
            <Lock className="w-4 h-4 flex-shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              <strong>You are editing your own account.</strong> Anti-lockout protections prevent self-demotion or self-deactivation.
            </span>
          </div>
        )}

        {/* Error Alert */}
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Mode Selector Tabs */}
        <div className="flex space-x-2 border-b border-border mb-4 pb-2">
          <button
            type="button"
            onClick={() => setMode('edit')}
            className={`text-xs font-medium px-3 py-1.5 rounded-md transition-colors ${
              mode === 'edit'
                ? 'bg-muted text-foreground border border-border font-semibold'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Role & Status
          </button>
          {!isSelf && admin.is_active && (
            <button
              type="button"
              onClick={() => setMode('deactivate')}
              className={`text-xs font-medium px-3 py-1.5 rounded-md transition-colors ${
                mode === 'deactivate'
                  ? 'bg-destructive/10 text-destructive border border-destructive/30 font-semibold'
                  : 'text-muted-foreground hover:text-destructive'
              }`}
            >
              Deactivate Account
            </button>
          )}
        </div>

        {mode === 'edit' ? (
          <form onSubmit={handleUpdate} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-foreground mb-2">Authority Level</label>
              <div className="grid grid-cols-2 gap-3">
                <div
                  onClick={() => {
                    if (isSelf && admin.is_superuser) return;
                    setRole('STAFF');
                  }}
                  className={`cursor-pointer rounded-lg p-3 border transition-colors ${
                    role === 'STAFF'
                      ? 'bg-primary/10 border-primary text-foreground ring-1 ring-primary'
                      : 'bg-muted/40 border-border text-muted-foreground hover:border-border/80 hover:bg-muted/60'
                  } ${isSelf && admin.is_superuser ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <div className="flex items-center space-x-2 mb-1">
                    <Shield className={`w-4 h-4 ${role === 'STAFF' ? 'text-primary' : 'text-muted-foreground'}`} />
                    <span className="text-xs font-semibold text-foreground">Platform Staff</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-snug">
                    Access platform organizations and status. No admin management.
                  </p>
                </div>

                <div
                  onClick={() => setRole('SUPERUSER')}
                  className={`cursor-pointer rounded-lg p-3 border transition-colors ${
                    role === 'SUPERUSER'
                      ? 'bg-purple-500/10 border-purple-500 text-foreground ring-1 ring-purple-500'
                      : 'bg-muted/40 border-border text-muted-foreground hover:border-border/80 hover:bg-muted/60'
                  }`}
                >
                  <div className="flex items-center space-x-2 mb-1">
                    <ShieldAlert className={`w-4 h-4 ${role === 'SUPERUSER' ? 'text-purple-600 dark:text-purple-400' : 'text-muted-foreground'}`} />
                    <span className="text-xs font-semibold text-foreground">Superuser</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-snug">
                    Highest platform authority. Manage both organizations and administrators.
                  </p>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-foreground mb-2">Account State</label>
              <div className="grid grid-cols-2 gap-3">
                <div
                  onClick={() => setIsActive(true)}
                  className={`cursor-pointer rounded-lg p-3 border transition-colors ${
                    isActive
                      ? 'bg-emerald-500/10 border-emerald-500 text-foreground ring-1 ring-emerald-500'
                      : 'bg-muted/40 border-border text-muted-foreground hover:border-border/80 hover:bg-muted/60'
                  }`}
                >
                  <div className="flex items-center space-x-2 mb-1">
                    <UserCheck className={`w-4 h-4 ${isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground'}`} />
                    <span className="text-xs font-semibold text-foreground">Active</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-snug">Allowed to authenticate and use platform authority.</p>
                </div>

                <div
                  onClick={() => {
                    if (isSelf) return;
                    setIsActive(false);
                  }}
                  className={`cursor-pointer rounded-lg p-3 border transition-colors ${
                    !isActive
                      ? 'bg-rose-500/10 border-rose-500 text-foreground ring-1 ring-rose-500'
                      : 'bg-muted/40 border-border text-muted-foreground hover:border-border/80 hover:bg-muted/60'
                  } ${isSelf ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <div className="flex items-center space-x-2 mb-1">
                    <UserX className={`w-4 h-4 ${!isActive ? 'text-rose-600 dark:text-rose-400' : 'text-muted-foreground'}`} />
                    <span className="text-xs font-semibold text-foreground">Inactive</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-snug">Account is suspended from logging in.</p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end space-x-3 pt-3 border-t border-border">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isPending}
                variant="primary"
              >
                {isPending ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleDeactivate} className="space-y-4">
            <div className="p-3 bg-destructive/10 rounded-lg border border-destructive/20 text-destructive text-xs flex items-start space-x-2.5">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>
                Deactivating <strong>{admin.email}</strong> will revoke all platform authority immediately.
                The system requires at least one active superuser to remain.
              </span>
            </div>

            <div>
              <label
                htmlFor="deactivate-reason"
                className="block text-xs font-medium text-foreground mb-1 cursor-pointer select-none hover:text-primary transition-colors"
              >
                Deactivation Reason (Optional)
              </label>
              <Input
                id="deactivate-reason"
                value={deactivateReason}
                onChange={(e) => setDeactivateReason(e.target.value)}
                placeholder="e.g. Offboarding, role re-assignment"
                disabled={isPending}
                className="border-border hover:border-primary/60 focus:border-primary transition-all cursor-text shadow-2xs"
              />
            </div>

            <div className="flex items-center justify-end space-x-3 pt-3 border-t border-border">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isPending}
                variant="destructive"
              >
                {isPending ? 'Deactivating...' : 'Confirm Deactivation'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
