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
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-lg w-full p-6 shadow-2xl relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-200 transition-colors"
          disabled={isPending}
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center space-x-3 mb-4">
          <div className="p-2.5 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
            {mode === 'edit' ? <Shield className="w-6 h-6" /> : <UserX className="w-6 h-6 text-rose-400" />}
          </div>
          <div>
            <h3 className="text-lg font-semibold text-white">
              {mode === 'edit' ? 'Manage Administrator' : 'Deactivate Administrator'}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">{admin.email}</p>
          </div>
        </div>

        {/* Self-Demotion Alert */}
        {isSelf && (
          <div className="mb-4 p-3 rounded-lg bg-amber-950/40 border border-amber-800/80 text-amber-300 text-xs flex items-center space-x-2.5">
            <Lock className="w-4 h-4 flex-shrink-0 text-amber-400" />
            <span>
              <strong>You are editing your own account.</strong> Anti-lockout protections prevent self-demotion or self-deactivation.
            </span>
          </div>
        )}

        {/* Error Alert */}
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-300 text-xs flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Mode Selector Tabs */}
        <div className="flex space-x-2 border-b border-slate-800 mb-4 pb-2">
          <button
            type="button"
            onClick={() => setMode('edit')}
            className={`text-xs font-medium px-3 py-1.5 rounded-md transition-colors ${
              mode === 'edit'
                ? 'bg-slate-800 text-white border border-slate-700'
                : 'text-slate-400 hover:text-slate-200'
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
                  ? 'bg-rose-950/60 text-rose-300 border border-rose-800'
                  : 'text-slate-400 hover:text-rose-400'
              }`}
            >
              Deactivate Account
            </button>
          )}
        </div>

        {mode === 'edit' ? (
          <form onSubmit={handleUpdate} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">Authority Level</label>
              <div className="grid grid-cols-2 gap-3">
                <div
                  onClick={() => {
                    if (isSelf && admin.is_superuser) return;
                    setRole('STAFF');
                  }}
                  className={`cursor-pointer rounded-lg p-3 border transition-colors ${
                    role === 'STAFF'
                      ? 'bg-indigo-950/40 border-indigo-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                  } ${isSelf && admin.is_superuser ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <div className="flex items-center space-x-2 mb-1">
                    <Shield className={`w-4 h-4 ${role === 'STAFF' ? 'text-indigo-400' : 'text-slate-500'}`} />
                    <span className="text-xs font-semibold">Platform Staff</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">
                    Access platform organizations and status. No admin management.
                  </p>
                </div>

                <div
                  onClick={() => setRole('SUPERUSER')}
                  className={`cursor-pointer rounded-lg p-3 border transition-colors ${
                    role === 'SUPERUSER'
                      ? 'bg-purple-950/40 border-purple-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center space-x-2 mb-1">
                    <ShieldAlert className={`w-4 h-4 ${role === 'SUPERUSER' ? 'text-purple-400' : 'text-slate-500'}`} />
                    <span className="text-xs font-semibold">Superuser</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">
                    Highest platform authority. Manage both organizations and administrators.
                  </p>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">Account State</label>
              <div className="grid grid-cols-2 gap-3">
                <div
                  onClick={() => setIsActive(true)}
                  className={`cursor-pointer rounded-lg p-3 border transition-colors ${
                    isActive
                      ? 'bg-emerald-950/40 border-emerald-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center space-x-2 mb-1">
                    <UserCheck className={`w-4 h-4 ${isActive ? 'text-emerald-400' : 'text-slate-500'}`} />
                    <span className="text-xs font-semibold">Active</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">Allowed to authenticate and use platform authority.</p>
                </div>

                <div
                  onClick={() => {
                    if (isSelf) return;
                    setIsActive(false);
                  }}
                  className={`cursor-pointer rounded-lg p-3 border transition-colors ${
                    !isActive
                      ? 'bg-rose-950/40 border-rose-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                  } ${isSelf ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <div className="flex items-center space-x-2 mb-1">
                    <UserX className={`w-4 h-4 ${!isActive ? 'text-rose-400' : 'text-slate-500'}`} />
                    <span className="text-xs font-semibold">Inactive</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">Account is suspended from logging in.</p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-800">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={isPending}
                className="border-slate-700 text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isPending}
                className="bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                {isPending ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleDeactivate} className="space-y-4">
            <div className="p-3 bg-rose-950/40 rounded-lg border border-rose-800/80 text-rose-300 text-xs flex items-start space-x-2.5">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>
                Deactivating <strong>{admin.email}</strong> will revoke all platform authority immediately.
                The system requires at least one active superuser to remain.
              </span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Deactivation Reason (Optional)
              </label>
              <Input
                value={deactivateReason}
                onChange={(e) => setDeactivateReason(e.target.value)}
                placeholder="e.g. Offboarding, role re-assignment"
                disabled={isPending}
                className="bg-slate-950 border-slate-800 text-white placeholder-slate-500 text-sm focus:border-rose-500"
              />
            </div>

            <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-800">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={isPending}
                className="border-slate-700 text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isPending}
                className="bg-rose-600 hover:bg-rose-700 text-white"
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
