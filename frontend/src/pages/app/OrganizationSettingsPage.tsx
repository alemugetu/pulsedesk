/**
 * Organization Settings Page.
 * 
 * Displays and manages organization settings with proper tenant isolation
 * and RBAC permission checks.
 * 
 * Backend permissions:
 * - View: settings.view
 * - Manage: settings.manage
 */

import { ArrowRight, CreditCard } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useOrganizationContext } from '../../features/organizations/context/organizationContextDef';
import { useOrganizationSettings } from '../../features/organization-settings';
import {
  OrganizationSettingsForm,
} from '../../features/organization-settings';
import { OrganizationBrandingSection } from '../../features/organization-settings/components/OrganizationBrandingSection';
import { OrganizationBrand } from '../../features/organizations/components/OrganizationBrand';
import { Loading } from '../../components/ui/Loading';
import { ErrorState } from '../../components/ui/ErrorState';
import { Card, CardContent } from '../../components/ui/Card';

export function OrganizationSettingsPage() {
  const { currentOrganization, hasPermission } = useOrganizationContext();
  const {
    data: settings,
    isLoading,
    error,
    updateSettingsAsync,
    isUpdating,
    updateError,
    invalidateSettings,
  } = useOrganizationSettings();

  // Permission checks
  const canView = hasPermission('settings.view');
  const canManage = hasPermission('settings.manage');

  // Handle permission denied
  if (!canView) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Card className="max-w-md">
          <CardContent className="pt-6">
            <p className="text-center text-muted-foreground">
              You do not have permission to view organization settings.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Handle loading state
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loading text="Loading settings..." />
      </div>
    );
  }

  // Handle error state
  if (error) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <ErrorState
          title="Failed to load settings"
          description="There was an error loading the organization settings. Please try again."
          onRetry={() => invalidateSettings()}
        />
      </div>
    );
  }

  // Handle no organization
  if (!currentOrganization) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Card className="max-w-md">
          <CardContent className="pt-6">
            <p className="text-center text-muted-foreground">
              Please select an organization to view its settings.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Handle no settings data
  if (!settings) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Card className="max-w-md">
          <CardContent className="pt-6">
            <p className="text-center text-muted-foreground">
              No settings found for this organization.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Handle save
  const handleSave = async (data: Parameters<typeof updateSettingsAsync>[0]) => {
    await updateSettingsAsync(data);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          Organization Settings
        </h1>
        <div className="flex items-center gap-2 text-muted-foreground flex-wrap">
          <span>Configure operational settings for</span>
          <OrganizationBrand
            organizationId={currentOrganization.id}
            organizationName={currentOrganization.name}
            size="sm"
            nameClassName="font-semibold text-foreground"
          />
        </div>
      </div>

      {/* Company Branding Section */}
      <OrganizationBrandingSection
        organizationId={currentOrganization.id}
        organizationName={currentOrganization.name}
        canManage={canManage}
      />

      {/* Subscription & Plan Tier Navigation Banner */}
      <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-primary/10 text-primary">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-foreground">
              Subscription & Plan Tier
            </h4>
            <p className="text-xs text-muted-foreground mt-0.5">
              Manage commercial plan upgrades, agent seat limits, payment methods, and billing history in the dedicated Subscription center.
            </p>
          </div>
        </div>
        <Link
          to="/app/subscription"
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors shrink-0 shadow-xs"
        >
          <span>View Subscription</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Settings Form */}
      <OrganizationSettingsForm
        settings={settings}
        canManage={canManage}
        onSave={handleSave}
        isSaving={isUpdating}
        saveError={updateError}
      />
    </div>
  );
}
