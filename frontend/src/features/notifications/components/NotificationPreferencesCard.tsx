/**
 * NotificationPreferencesCard component.
 *
 * Allows users to configure their notification delivery preferences
 * for their active organization or global account.
 */

import { useState } from 'react';
import { Mail, Bell, Shield, Check, Loader2, RefreshCw } from 'lucide-react';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import {
  useCurrentNotificationPreferences,
  useUpdateNotificationPreferences,
} from '../hooks/useNotifications';
import { useCurrentOrganization } from '../../organizations/context/organizationContextDef';

export function NotificationPreferencesCard() {
  const currentOrg = useCurrentOrganization();
  const orgId = currentOrg?.id ?? null;

  const {
    data: preferences,
    isLoading,
    error,
    refetch,
  } = useCurrentNotificationPreferences(orgId);

  const updateMutation = useUpdateNotificationPreferences();

  const [prevPreferences, setPrevPreferences] = useState(preferences);
  const [emailEnabled, setEmailEnabled] = useState(preferences?.email_enabled ?? true);
  const [inAppEnabled, setInAppEnabled] = useState(preferences?.in_app_enabled ?? true);
  const [saveSuccess, setSaveSuccess] = useState(false);

  if (preferences && preferences !== prevPreferences) {
    setPrevPreferences(preferences);
    setEmailEnabled(preferences.email_enabled);
    setInAppEnabled(preferences.in_app_enabled);
  }

  const handleSave = () => {
    updateMutation.mutate(
      {
        organization_id: orgId,
        email_enabled: emailEnabled,
        in_app_enabled: inAppEnabled,
      },
      {
        onSuccess: () => {
          setSaveSuccess(true);
          setTimeout(() => setSaveSuccess(false), 3000);
        },
      }
    );
  };

  const hasChanges =
    preferences &&
    (emailEnabled !== preferences.email_enabled || inAppEnabled !== preferences.in_app_enabled);

  if (isLoading) {
    return (
      <Card className="p-6 border-border/80 bg-card/40 backdrop-blur-sm flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
        <span className="ml-2 text-sm text-muted-foreground">Loading preferences...</span>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="p-6 border-destructive/20 bg-destructive/5 text-center">
        <p className="text-sm font-medium text-destructive">Failed to load notification preferences.</p>
        <Button variant="outline" size="sm" onClick={() => refetch()} className="mt-3 gap-1.5 text-xs">
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </Button>
      </Card>
    );
  }

  return (
    <Card className="p-6 border-border/80 bg-card/60 backdrop-blur-md space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/60 pb-4">
        <div>
          <h2 className="text-lg font-bold text-foreground">Notification Preferences</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manage how and where you receive incident updates, billing alerts, and system broadcasts for{' '}
            <span className="font-semibold text-foreground">
              {currentOrg?.name ?? 'your account'}
            </span>
            .
          </p>
        </div>

        <div className="flex items-center gap-2">
          {saveSuccess && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Saved
            </span>
          )}

          <Button
            variant="primary"
            size="sm"
            onClick={handleSave}
            disabled={updateMutation.isPending || !hasChanges}
            className="gap-1.5"
          >
            {updateMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Save Preferences</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Email Channel Switch */}
        <div className="p-4 rounded-xl border border-border bg-card/80 hover:bg-card transition-colors flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
              <Mail className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">Email Notifications</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Receive important invoices, SLA warnings, invitations, and password alerts directly in your inbox.
              </p>
            </div>
          </div>

          <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-1">
            <input
              type="checkbox"
              checked={emailEnabled}
              onChange={(e) => setEmailEnabled(e.target.checked)}
              className="sr-only peer"
              aria-label="Toggle email notifications"
            />
            <div className="w-11 h-6 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
          </label>
        </div>

        {/* In-App Channel Switch */}
        <div className="p-4 rounded-xl border border-border bg-card/80 hover:bg-card transition-colors flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-lg bg-purple-500/10 border border-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0 mt-0.5">
              <Bell className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">In-App Notifications</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Receive live alerts in the navigation bell dropdown and full Notification Center dashboard.
              </p>
            </div>
          </div>

          <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-1">
            <input
              type="checkbox"
              checked={inAppEnabled}
              onChange={(e) => setInAppEnabled(e.target.checked)}
              className="sr-only peer"
              aria-label="Toggle in-app notifications"
            />
            <div className="w-11 h-6 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
          </label>
        </div>
      </div>

      {/* Security Override Banner */}
      <div className="p-3.5 rounded-xl border border-amber-500/20 bg-amber-500/5 flex items-center gap-3">
        <Shield className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
        <p className="text-xs text-muted-foreground">
          <strong className="text-foreground">Critical Security Overrides:</strong> Essential security alerts
          (e.g., password reset, suspicious login, tenant suspension) are always delivered via all channels
          regardless of user preferences to guarantee account security.
        </p>
      </div>
    </Card>
  );
}
