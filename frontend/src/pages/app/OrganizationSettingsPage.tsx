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

import { useState } from 'react';
import { ArrowRight, CreditCard, Sliders, Bookmark, Sparkles, Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useOrganizationContext } from '../../features/organizations/context/organizationContextDef';
import { usePermissions } from '../../features/permissions';
import { useOrganizationSettings } from '../../features/organization-settings';
import {
  OrganizationSettingsForm,
  CustomFieldsSettingsCard,
  IncidentTemplatesSettingsCard,
} from '../../features/organization-settings';
import { OrganizationBrandingSection } from '../../features/organization-settings/components/OrganizationBrandingSection';
import { OrganizationBrand } from '../../features/organizations/components/OrganizationBrand';
import { Loading } from '../../components/ui/Loading';
import { ErrorState } from '../../components/ui/ErrorState';
import { Card, CardContent } from '../../components/ui/Card';

export function OrganizationSettingsPage() {
  const { currentOrganization } = useOrganizationContext();
  const { hasPermission } = usePermissions();
  const [activeTab, setActiveTab] = useState<'general' | 'templates' | 'custom_fields'>('general');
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

      {!canManage && (
        <div className="p-3 bg-muted/60 border border-border/80 rounded-lg text-xs text-muted-foreground flex items-center gap-2">
          <Lock className="w-4 h-4 text-muted-foreground shrink-0" />
          <span>You have read-only access to organization settings. Editing these settings requires the <code>settings.manage</code> permission.</span>
        </div>
      )}

      {/* Settings Navigation Tabs */}
      <div className="flex items-center gap-1.5 p-1 bg-muted/50 rounded-xl border border-border/80 w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('general')}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-sm transition-all ${
            activeTab === 'general'
              ? 'bg-card text-foreground font-semibold shadow-xs'
              : 'text-muted-foreground hover:text-foreground'
          }`}
          data-testid="tab-general-settings"
        >
          <Sliders className="w-4 h-4 text-primary" />
          <span>General & Defaults</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('templates')}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-sm transition-all ${
            activeTab === 'templates'
              ? 'bg-card text-foreground font-semibold shadow-xs'
              : 'text-muted-foreground hover:text-foreground'
          }`}
          data-testid="tab-templates"
        >
          <Bookmark className="w-4 h-4 text-primary" />
          <span>Incident Templates</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('custom_fields')}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-sm transition-all ${
            activeTab === 'custom_fields'
              ? 'bg-card text-foreground font-semibold shadow-xs'
              : 'text-muted-foreground hover:text-foreground'
          }`}
          data-testid="tab-custom-fields"
        >
          <Sparkles className="w-4 h-4 text-amber-500" />
          <span>Custom Fields</span>
        </button>
      </div>

      {activeTab === 'general' && (
        <div className="space-y-6">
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
      )}

      {activeTab === 'templates' && (
        <IncidentTemplatesSettingsCard canManage={canManage} />
      )}

      {activeTab === 'custom_fields' && (
        <CustomFieldsSettingsCard canManage={canManage} />
      )}
    </div>
  );
}
