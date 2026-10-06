/**
 * Modal dialog for provisioning a new platform administrator or promoting an existing user.
 * Phase 01C - Platform Administrator Management.
 */

import { useEffect, useRef, useState } from 'react';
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

  const emailInputRef = useRef<HTMLInputElement>(null);
  const createAdminMutation = useCreatePlatformAdministrator();

  // Auto text pointer: Automatically focus the email input upon opening modal
  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        emailInputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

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
    <div className="fixed inset-0 z-50 overflow-y-auto bg-background/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="relative w-full max-w-lg rounded-xl border border-border bg-card text-card-foreground shadow-2xl p-4 sm:p-6 my-auto">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer"
          disabled={createAdminMutation.isPending}
          aria-label="Close dialog"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center space-x-3 mb-4">
          <div className="p-2.5 rounded-lg bg-primary/10 border border-primary/20 text-primary">
            <UserPlus className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-foreground">Add Platform Administrator</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Provision a new account or elevate an existing user to platform authority.
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 1. Email Address Input */}
          <div>
            <label
              htmlFor="admin-email"
              className="block text-xs font-medium text-foreground mb-1 cursor-pointer select-none hover:text-primary transition-colors"
            >
              Email Address <span className="text-destructive">*</span>
            </label>
            <Input
              ref={emailInputRef}
              id="admin-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@pulsedesk.com"
              required
              autoFocus
              autoComplete="email"
              disabled={createAdminMutation.isPending}
              className="border-border hover:border-primary/60 focus:border-primary transition-all cursor-text shadow-2xs"
            />
            <p className="text-xs text-muted-foreground mt-1">
              If an account already exists with this email, it will be promoted to platform authority.
            </p>
          </div>

          {/* 2. Password Input (Switched to below Email) */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="admin-password"
                className="block text-xs font-medium text-foreground cursor-pointer select-none hover:text-primary transition-colors"
              >
                Password
              </label>
              <span className="text-[11px] text-muted-foreground">
                Min. 8 characters
              </span>
            </div>
            <div className="relative">
              <Input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password for administrator"
                autoComplete="new-password"
                disabled={createAdminMutation.isPending}
                className="pr-10 border-border hover:border-primary/60 focus:border-primary transition-all cursor-text shadow-2xs"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors cursor-pointer p-0.5 rounded-sm"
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
            <p className="text-xs text-muted-foreground mt-1">
              Set an initial password for this account. If elevating an existing user, leave blank to keep their current password.
            </p>
          </div>

          {/* 3. Name Information (First Name and Last Name below Password) */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="admin-first-name"
                className="block text-xs font-medium text-foreground mb-1 cursor-pointer select-none hover:text-primary transition-colors"
              >
                First Name
              </label>
              <Input
                id="admin-first-name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Jane"
                autoComplete="given-name"
                disabled={createAdminMutation.isPending}
                className="border-border hover:border-primary/60 focus:border-primary transition-all cursor-text shadow-2xs"
              />
            </div>
            <div>
              <label
                htmlFor="admin-last-name"
                className="block text-xs font-medium text-foreground mb-1 cursor-pointer select-none hover:text-primary transition-colors"
              >
                Last Name
              </label>
              <Input
                id="admin-last-name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Doe"
                autoComplete="family-name"
                disabled={createAdminMutation.isPending}
                className="border-border hover:border-primary/60 focus:border-primary transition-all cursor-text shadow-2xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-foreground mb-2">Platform Authority Level</label>
            <div className="grid grid-cols-2 gap-3">
              <div
                onClick={() => setIsSuperuser(false)}
                className={`cursor-pointer rounded-lg p-3 border transition-colors ${
                  !isSuperuser
                    ? 'bg-primary/10 border-primary text-foreground ring-1 ring-primary'
                    : 'bg-muted/40 border-border text-muted-foreground hover:border-border/80 hover:bg-muted/60'
                }`}
              >
                <div className="flex items-center space-x-2 mb-1">
                  <Shield className={`w-4 h-4 ${!isSuperuser ? 'text-primary' : 'text-muted-foreground'}`} />
                  <span className="text-xs font-semibold text-foreground">Platform Staff</span>
                </div>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  Organization oversight and lifecycle status control. Cannot manage admins.
                </p>
              </div>

              <div
                onClick={() => setIsSuperuser(true)}
                className={`cursor-pointer rounded-lg p-3 border transition-colors ${
                  isSuperuser
                    ? 'bg-purple-500/10 border-purple-500 text-foreground ring-1 ring-purple-500'
                    : 'bg-muted/40 border-border text-muted-foreground hover:border-border/80 hover:bg-muted/60'
                }`}
              >
                <div className="flex items-center space-x-2 mb-1">
                  <ShieldAlert className={`w-4 h-4 ${isSuperuser ? 'text-purple-600 dark:text-purple-400' : 'text-muted-foreground'}`} />
                  <span className="text-xs font-semibold text-foreground">Superuser</span>
                </div>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  Highest authority. Full access to organizations and administrator roster.
                </p>
              </div>
            </div>
          </div>

          <div className="p-3 bg-muted/50 rounded-lg border border-border flex items-start space-x-2.5">
            <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 flex-shrink-0" />
            <p className="text-xs text-muted-foreground leading-relaxed">
              New accounts will be automatically verified and active. Passwords can be reset via the authentication portal.
            </p>
          </div>

          <div className="flex items-center justify-end space-x-3 pt-3 border-t border-border">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={createAdminMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={createAdminMutation.isPending}
              variant="primary"
            >
              {createAdminMutation.isPending ? 'Provisioning...' : 'Provision Administrator'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
