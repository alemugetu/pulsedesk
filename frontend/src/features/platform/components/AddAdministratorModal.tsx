/**
 * Modal dialog for provisioning a new platform administrator or promoting an existing user.
 * Phase 01C - Platform Administrator Management.
 */

import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle,
  Eye,
  EyeOff,
  Shield,
  ShieldAlert,
  UserPlus,
  X,
} from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { useCreatePlatformAdministrator } from '../hooks/usePlatformAdministrators';

interface AddAdministratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function AddAdministratorModal({
  isOpen,
  onClose,
  onSuccess,
}: AddAdministratorModalProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [isSuperuser, setIsSuperuser] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createAdminMutation = useCreatePlatformAdministrator();

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Email address is required.');
      return;
    }

    const cleanPassword = password.trim();
    if (cleanPassword && cleanPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    try {
      await createAdminMutation.mutateAsync({
        email: cleanEmail,
        password: cleanPassword || undefined,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        is_superuser: isSuperuser,
      });

      setEmail('');
      setPassword('');
      setShowPassword(false);
      setFirstName('');
      setLastName('');
      setIsSuperuser(false);
      onSuccess?.();
      onClose();
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { detail?: string; email?: string[] } } }).response?.data?.detail ||
            (err as { response?: { data?: { email?: string[] } } }).response?.data?.email?.[0] ||
            'Failed to provision administrator.'
          : err instanceof Error
          ? err.message
          : 'Failed to provision administrator.';
      setError(message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-lg w-full p-6 shadow-2xl relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-200 transition-colors"
          disabled={createAdminMutation.isPending}
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center space-x-3 mb-4">
          <div className="p-2.5 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
            <UserPlus className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-white">Add Platform Administrator</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Provision a new account or elevate an existing user to platform authority.
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-300 text-xs flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Email Address <span className="text-rose-400">*</span>
            </label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@pulsedesk.com"
              required
              disabled={createAdminMutation.isPending}
              className="bg-slate-950 border-slate-800 text-white placeholder-slate-500 text-sm focus:border-indigo-500"
            />
            <p className="text-xs text-slate-500 mt-1">
              If an account already exists with this email, it will be promoted to platform authority.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">First Name</label>
              <Input
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Jane"
                disabled={createAdminMutation.isPending}
                className="bg-slate-950 border-slate-800 text-white placeholder-slate-500 text-sm focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Last Name</label>
              <Input
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Doe"
                disabled={createAdminMutation.isPending}
                className="bg-slate-950 border-slate-800 text-white placeholder-slate-500 text-sm focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-slate-300">
                Password
              </label>
              <span className="text-[11px] text-slate-500">
                Min. 8 characters
              </span>
            </div>
            <div className="relative">
              <Input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password for administrator"
                disabled={createAdminMutation.isPending}
                className="bg-slate-950 border-slate-800 text-white placeholder-slate-500 text-sm focus:border-indigo-500 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 transition-colors"
                tabIndex={-1}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Set an initial password for this account. If elevating an existing user, leave blank to keep their current password.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-2">Platform Authority Level</label>
            <div className="grid grid-cols-2 gap-3">
              <div
                onClick={() => setIsSuperuser(false)}
                className={`cursor-pointer rounded-lg p-3 border transition-colors ${
                  !isSuperuser
                    ? 'bg-indigo-950/40 border-indigo-500 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center space-x-2 mb-1">
                  <Shield className={`w-4 h-4 ${!isSuperuser ? 'text-indigo-400' : 'text-slate-500'}`} />
                  <span className="text-xs font-semibold">Platform Staff</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-snug">
                  Organization oversight and lifecycle status control. Cannot manage admins.
                </p>
              </div>

              <div
                onClick={() => setIsSuperuser(true)}
                className={`cursor-pointer rounded-lg p-3 border transition-colors ${
                  isSuperuser
                    ? 'bg-purple-950/40 border-purple-500 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center space-x-2 mb-1">
                  <ShieldAlert className={`w-4 h-4 ${isSuperuser ? 'text-purple-400' : 'text-slate-500'}`} />
                  <span className="text-xs font-semibold">Superuser</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-snug">
                  Highest authority. Full access to organizations and administrator roster.
                </p>
              </div>
            </div>
          </div>

          <div className="p-3 bg-slate-950/80 rounded-lg border border-slate-800/80 flex items-start space-x-2.5">
            <CheckCircle className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
            <p className="text-xs text-slate-400 leading-relaxed">
              New accounts will be automatically verified and active. Passwords can be reset via the authentication portal.
            </p>
          </div>

          <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-800">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={createAdminMutation.isPending}
              className="border-slate-700 text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={createAdminMutation.isPending}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              {createAdminMutation.isPending ? 'Provisioning...' : 'Provision Administrator'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
