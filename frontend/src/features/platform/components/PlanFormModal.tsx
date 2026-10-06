/**
 * Modal dialog for Creating and Editing Commercial Subscription Plans.
 * Startup Capability 03 — Phase 03B.
 */

import { useState } from 'react';
import { Check, Info, Layers, Plus, Trash2, X } from 'lucide-react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import type { Plan, PlanCreatePayload, PlanUpdatePayload } from '../types/subscriptions';

interface PlanFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: PlanCreatePayload | PlanUpdatePayload) => Promise<void>;
  plan?: Plan | null; // null if create mode, Plan if edit mode
  isLoading?: boolean;
}

interface PlanFormContentProps {
  plan?: Plan | null;
  onClose: () => void;
  onSubmit: (payload: PlanCreatePayload | PlanUpdatePayload) => Promise<void>;
  isLoading: boolean;
}

function PlanFormContent({
  plan,
  onClose,
  onSubmit,
  isLoading,
}: PlanFormContentProps) {
  const isEditMode = Boolean(plan);

  // Form states initialized directly from plan prop
  const [code, setCode] = useState(plan ? plan.code : '');
  const [name, setName] = useState(plan ? plan.name : '');
  const [description, setDescription] = useState(plan ? (plan.description || '') : '');
  const [priceMonthly, setPriceMonthly] = useState<string>(
    plan ? String(plan.price_monthly) : '0.00'
  );
  const [priceYearly, setPriceYearly] = useState<string>(
    plan ? String(plan.price_yearly) : '0.00'
  );
  const [currency, setCurrency] = useState(plan ? (plan.currency || 'ETB') : 'ETB');
  const [trialDays, setTrialDays] = useState<number>(plan ? (plan.trial_days ?? 14) : 14);
  const [isDefault, setIsDefault] = useState(plan ? Boolean(plan.is_default) : false);
  const [maxAgents, setMaxAgents] = useState<number>(plan ? (plan.max_agents ?? 5) : 5);
  const [maxTeams, setMaxTeams] = useState<number>(plan ? (plan.max_teams ?? 2) : 2);

  // Dynamic feature bullet points
  const [featuresList, setFeaturesList] = useState<string[]>(
    plan && Array.isArray(plan.features_list)
      ? plan.features_list
      : ['Up to 5 Agent Seats', '2 Support Teams', 'Standard Incident SLA']
  );
  const [newFeatureInput, setNewFeatureInput] = useState('');

  // Feature Flags
  const [flags, setFlags] = useState<{
    custom_sla: boolean;
    export_reports: boolean;
    api_access: boolean;
    priority_support: boolean;
  }>({
    custom_sla: Boolean(plan?.feature_flags?.custom_sla),
    export_reports: Boolean(plan?.feature_flags?.export_reports),
    api_access: Boolean(plan?.feature_flags?.api_access),
    priority_support: Boolean(plan?.feature_flags?.priority_support),
  });

  const [error, setError] = useState<string | null>(null);

  // Auto-slugify code when typing name in create mode
  const handleNameChange = (val: string) => {
    setName(val);
    if (!isEditMode && !code) {
      setCode(
        val
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
      );
    }
  };

  const handleAddFeature = () => {
    const trimmed = newFeatureInput.trim();
    if (trimmed && !featuresList.includes(trimmed)) {
      setFeaturesList([...featuresList, trimmed]);
      setNewFeatureInput('');
    }
  };

  const handleRemoveFeature = (index: number) => {
    setFeaturesList(featuresList.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Plan name is required.');
      return;
    }

    if (!isEditMode && !code.trim()) {
      setError('Plan code slug is required.');
      return;
    }

    const payload: PlanCreatePayload | PlanUpdatePayload = {
      name: name.trim(),
      description: description.trim(),
      price_monthly: parseFloat(priceMonthly) || 0,
      price_yearly: parseFloat(priceYearly) || 0,
      currency: currency.trim().toUpperCase(),
      trial_days: Number(trialDays) || 0,
      is_default: isDefault,
      max_agents: Number(maxAgents) || 0,
      max_teams: Number(maxTeams) || 0,
      feature_flags: flags,
      features_list: featuresList,
    };

    if (!isEditMode) {
      (payload as PlanCreatePayload).code = code.trim().toLowerCase();
    }

    try {
      await onSubmit(payload);
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to save subscription plan.'
      );
    }
  };

  return (
    <>
      {/* Modal Header */}
      <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-border bg-muted/30">
        <div className="flex items-center space-x-3">
          <div className="p-2 rounded-lg bg-primary/10 text-primary shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-foreground">
              {isEditMode ? `Edit Plan — ${plan?.name}` : 'Provision New Subscription Plan'}
            </h2>
            <p className="text-xs text-muted-foreground line-clamp-1 sm:line-clamp-none">
              Configure commercial tier service limits, pricing, and entitlement capabilities.
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0 ml-2"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Scrollable Form Body */}
      <form onSubmit={handleSubmit} className="overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5 sm:space-y-6 flex-1 text-xs">
        {error && (
          <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive flex items-center space-x-2">
            <Info className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

          {/* Section 1: Identification */}
          <div className="space-y-3">
            <h3 className="font-semibold text-sm text-foreground flex items-center justify-between">
              <span>Plan Identification</span>
              {isEditMode && (
                <Badge variant="outline" className="font-mono text-[10px]">
                  ID: {plan?.id.slice(0, 8)}...
                </Badge>
              )}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-muted-foreground font-medium mb-1">
                  Plan Name <span className="text-destructive">*</span>
                </label>
                <Input
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="e.g. Professional Plan"
                  required
                />
              </div>
              <div>
                <label className="block text-muted-foreground font-medium mb-1">
                  Slug Code <span className="text-destructive">*</span>
                </label>
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="e.g. professional"
                  disabled={isEditMode}
                  className={isEditMode ? 'bg-muted cursor-not-allowed font-mono' : 'font-mono'}
                  required
                />
                {isEditMode && (
                  <span className="text-[10px] text-muted-foreground mt-0.5 block">
                    Plan code is permanent to maintain tenant subscription references.
                  </span>
                )}
              </div>
            </div>

            <div>
              <label className="block text-muted-foreground font-medium mb-1">Description</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                placeholder="Brief summary of tier target audience and service capabilities..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-input bg-background text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>

          {/* Section 2: Pricing & Billing */}
          <div className="space-y-3 border-t border-border pt-4">
            <h3 className="font-semibold text-sm text-foreground">Commercial Pricing</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-1">
                <label className="block text-muted-foreground font-medium mb-1">Currency</label>
                <Input
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  placeholder="ETB"
                  className="uppercase font-semibold"
                />
              </div>
              <div className="sm:col-span-1">
                <label className="block text-muted-foreground font-medium mb-1">
                  Monthly Price
                </label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={priceMonthly}
                  onChange={(e) => setPriceMonthly(e.target.value)}
                  placeholder="0.00"
                />
              </div>
              <div className="sm:col-span-1">
                <label className="block text-muted-foreground font-medium mb-1">
                  Yearly Price
                </label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={priceYearly}
                  onChange={(e) => setPriceYearly(e.target.value)}
                  placeholder="0.00"
                />
              </div>
              <div className="sm:col-span-1">
                <label className="block text-muted-foreground font-medium mb-1">
                  Trial Days
                </label>
                <Input
                  type="number"
                  min="0"
                  value={trialDays}
                  onChange={(e) => setTrialDays(Number(e.target.value))}
                  placeholder="14"
                />
              </div>
            </div>

            <label className="flex items-center space-x-2.5 mt-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="w-4 h-4 rounded-sm border-input text-primary focus:ring-primary/20"
              />
              <div>
                <span className="font-medium text-foreground">Designate Default Onboarding Plan</span>
                <p className="text-[11px] text-muted-foreground">
                  New tenant organizations will automatically start a free trial on this plan.
                </p>
              </div>
            </label>
          </div>

          {/* Section 3: Capacity & Seat Limits */}
          <div className="space-y-3 border-t border-border pt-4">
            <h3 className="font-semibold text-sm text-foreground">Capacity & Seat Limits</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-muted-foreground font-medium">Max Agent Seats</label>
                  <span className="text-[11px] text-muted-foreground">
                    {maxAgents === 0 ? 'Unlimited' : `${maxAgents} seats`}
                  </span>
                </div>
                <Input
                  type="number"
                  min="0"
                  value={maxAgents}
                  onChange={(e) => setMaxAgents(Number(e.target.value))}
                  placeholder="0 for unlimited"
                />
                <span className="text-[10px] text-muted-foreground mt-0.5 block">
                  Set to 0 to permit unlimited agent user accounts.
                </span>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-muted-foreground font-medium">Max Teams</label>
                  <span className="text-[11px] text-muted-foreground">
                    {maxTeams === 0 ? 'Unlimited' : `${maxTeams} teams`}
                  </span>
                </div>
                <Input
                  type="number"
                  min="0"
                  value={maxTeams}
                  onChange={(e) => setMaxTeams(Number(e.target.value))}
                  placeholder="0 for unlimited"
                />
                <span className="text-[10px] text-muted-foreground mt-0.5 block">
                  Set to 0 to permit unlimited departmental teams.
                </span>
              </div>
            </div>
          </div>

          {/* Section 4: Feature Flags */}
          <div className="space-y-3 border-t border-border pt-4">
            <h3 className="font-semibold text-sm text-foreground">Entitlement Capabilities</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-start space-x-2 p-2.5 rounded-lg border border-border bg-muted/20 cursor-pointer hover:bg-muted/40 transition-colors">
                <input
                  type="checkbox"
                  checked={flags.custom_sla}
                  onChange={(e) => setFlags({ ...flags, custom_sla: e.target.checked })}
                  className="mt-0.5 w-4 h-4 rounded-sm border-input text-primary"
                />
                <div>
                  <span className="font-medium text-foreground">Custom SLA Policies</span>
                  <p className="text-[10px] text-muted-foreground">
                    Permits tenant to configure custom response & resolution targets.
                  </p>
                </div>
              </label>

              <label className="flex items-start space-x-2 p-2.5 rounded-lg border border-border bg-muted/20 cursor-pointer hover:bg-muted/40 transition-colors">
                <input
                  type="checkbox"
                  checked={flags.export_reports}
                  onChange={(e) => setFlags({ ...flags, export_reports: e.target.checked })}
                  className="mt-0.5 w-4 h-4 rounded-sm border-input text-primary"
                />
                <div>
                  <span className="font-medium text-foreground">Report Exports (CSV/PDF)</span>
                  <p className="text-[10px] text-muted-foreground">
                    Enables exporting analytics, incidents, and audit summaries.
                  </p>
                </div>
              </label>

              <label className="flex items-start space-x-2 p-2.5 rounded-lg border border-border bg-muted/20 cursor-pointer hover:bg-muted/40 transition-colors">
                <input
                  type="checkbox"
                  checked={flags.api_access}
                  onChange={(e) => setFlags({ ...flags, api_access: e.target.checked })}
                  className="mt-0.5 w-4 h-4 rounded-sm border-input text-primary"
                />
                <div>
                  <span className="font-medium text-foreground">REST API Access</span>
                  <p className="text-[10px] text-muted-foreground">
                    Allows organization programmatic API integration and webhooks.
                  </p>
                </div>
              </label>

              <label className="flex items-start space-x-2 p-2.5 rounded-lg border border-border bg-muted/20 cursor-pointer hover:bg-muted/40 transition-colors">
                <input
                  type="checkbox"
                  checked={flags.priority_support}
                  onChange={(e) => setFlags({ ...flags, priority_support: e.target.checked })}
                  className="mt-0.5 w-4 h-4 rounded-sm border-input text-primary"
                />
                <div>
                  <span className="font-medium text-foreground">24/7 Priority Support</span>
                  <p className="text-[10px] text-muted-foreground">
                    Designates account for dedicated SLA and high-priority escalation.
                  </p>
                </div>
              </label>
            </div>
          </div>

          {/* Section 5: Feature Bullet Points */}
          <div className="space-y-3 border-t border-border pt-4">
            <h3 className="font-semibold text-sm text-foreground">Plan Marketing Bullet Points</h3>
            <div className="flex space-x-2">
              <Input
                value={newFeatureInput}
                onChange={(e) => setNewFeatureInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddFeature();
                  }
                }}
                placeholder="e.g. Dedicated SLA monitoring..."
                className="flex-1"
              />
              <Button type="button" variant="outline" size="sm" onClick={handleAddFeature}>
                <Plus className="w-4 h-4 mr-1" />
                Add
              </Button>
            </div>

            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {featuresList.map((feature, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between px-3 py-1.5 rounded-md bg-muted/30 border border-border text-foreground"
                >
                  <div className="flex items-center space-x-2">
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    <span>{feature}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveFeature(idx)}
                    className="text-muted-foreground hover:text-destructive p-1 rounded-sm"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {featuresList.length === 0 && (
                <div className="text-center py-3 text-muted-foreground italic text-[11px]">
                  No marketing bullet points defined yet.
                </div>
              )}
            </div>
          </div>

          {/* Modal Footer */}
          <div className="sticky bottom-0 bg-card border-t border-border pt-4 -mx-4 sm:-mx-6 -mb-4 sm:-mb-5 px-4 sm:px-6 pb-4 flex items-center justify-end space-x-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? 'Saving...' : isEditMode ? 'Save Changes' : 'Create Plan Tier'}
            </Button>
          </div>
        </form>
    </>
  );
}

export function PlanFormModal({
  isOpen,
  onClose,
  onSubmit,
  plan,
  isLoading = false,
}: PlanFormModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl bg-card border border-border rounded-xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <PlanFormContent
          key={plan ? plan.id : 'create-new-plan'}
          plan={plan}
          onClose={onClose}
          onSubmit={onSubmit}
          isLoading={isLoading}
        />
      </div>
    </div>
  );
}
