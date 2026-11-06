/**
 * EscalationPoliciesPage component.
 *
 * Escalation policy management page for PulseDesk.
 *
 * Displays a list of escalation policies with create/edit capability, inline
 * management of escalation levels, and rule creation. All data is scoped to
 * the current organization and reads/writes flow through the real backend
 * Escalation API.
 *
 * Permission gates (UX-only; backend is authoritative):
 * - view: escalation.view
 * - manage: escalation.manage
 */

import { useState, useMemo } from 'react';
import {
  Plus,
  Siren,
  Pencil,
  Loader2,
  AlertCircle,
  ShieldAlert,
  Clock,
  Zap,
  CheckCircle2,
  Lock,
  Info,
  ChevronDown,
} from 'lucide-react';
import { cn } from '../../../utils/cn';
import { useCurrentOrganization, useOptionalOrganizationContext } from '../../organizations/context/organizationContextDef';
import { useTenantSubscription } from '../../subscriptions/hooks/useTenantSubscription';
import { useOrganizationRoles } from '../../organizations/hooks/useOrganizationRoles';
import { getApiErrorMessage } from '../../../api/errors';
import type { Role } from '../../organizations/types/role';
import { useEscalationPolicies } from '../hooks/useEscalationPolicies';
import {
  createEscalationPolicy,
  updateEscalationPolicy,
  createEscalationLevel,
  updateEscalationLevel,
  createEscalationRule,
} from '../services/escalationService';
import type { EscalationPolicy, EscalationLevel } from '../types/escalation.types';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Select, type SelectOption } from '../../../components/ui/Select';
import { EmptyState } from '../../../components/ui/EmptyState';
import { useQueryClient } from '@tanstack/react-query';

const SYSTEM_ROLE_ORDER: Record<string, number> = {
  'organization-owner': 1,
  'organization-admin': 2,
  'operations-manager': 3,
  'agent': 4,
  'viewer': 5,
};

const TARGET_TYPE_OPTIONS = [
  { value: 'ASSIGNEE', label: 'Current Assignee' },
  { value: 'ROLE', label: 'Role' },
];

const TRIGGER_OPTIONS = [
  { value: 'RESPONSE_BREACH', label: 'Response Breach' },
  { value: 'RESOLUTION_BREACH', label: 'Resolution Breach' },
];

export function EscalationPoliciesPage() {
  const organization = useCurrentOrganization();
  const orgContext = useOptionalOrganizationContext();
  const { data: policies, isLoading, error, refetch } = useEscalationPolicies();
  const { data: roles = [], isLoading: isLoadingRoles } = useOrganizationRoles(organization?.id ?? '');
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<EscalationPolicy | null>(null);
  const { hasFeature, planName } = useTenantSubscription(organization?.id);
  const canEscalate = hasFeature('escalations');
  const canManage = orgContext ? orgContext.hasPermission('escalation.manage') : !!organization;

  if (!organization) {
    return (
      <div className="space-y-6">
        <PageHeader />
        <Card>
          <CardContent>
            <EmptyState
              title="Select an organization"
              description="Select an organization to manage its escalation policies."
              icon={<Siren className="h-8 w-8" aria-hidden="true" />}
            />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        onCreate={() => setShowCreate(true)}
        canManage={canManage}
        isGated={!canEscalate}
      />

      {!canEscalate && (
        <div
          className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-900 dark:text-amber-300"
          role="status"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-semibold text-foreground">Escalation Policies Gated</h4>
              <p className="text-xs text-muted-foreground mt-0.5">
                Your organization is currently on the <span className="font-semibold text-foreground">{planName}</span> tier. Multi-level automated escalation policies and breach routing require a <span className="font-medium text-foreground">Professional</span> or <span className="font-medium text-foreground">Enterprise</span> subscription.
              </p>
            </div>
          </div>
          <a href="/subscription">
            <Button size="sm" variant="outline" className="shrink-0 gap-1.5 border-amber-500/30 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10">
              Upgrade Plan
            </Button>
          </a>
        </div>
      )}

      {/* Escalation Workflow Architecture Guide */}
      <EscalationWorkflowGuide />

      {(showCreate || editingPolicy) && (
        <PolicyForm
          policy={editingPolicy}
          onCancel={() => {
            setShowCreate(false);
            setEditingPolicy(null);
          }}
          onSaved={() => {
            setShowCreate(false);
            setEditingPolicy(null);
            refetch();
          }}
        />
      )}

      {isLoading && (
        <div className="flex justify-center py-16" role="status" aria-live="polite">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      )}

      {error && (
        <div className="flex flex-col items-center justify-center py-16" role="alert">
          <AlertCircle className="h-8 w-8 text-destructive mb-4" />
          <p className="text-sm text-destructive font-medium">Failed to load escalation policies</p>
          <p className="text-xs text-muted-foreground mt-1">
            {getApiErrorMessage(error, 'Unknown error')}
          </p>
          <Button className="mt-4" size="sm" variant="outline" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      )}

      {!isLoading && !error && (!policies || policies.length === 0) && (
        <Card>
          <CardContent>
            <EmptyState
              title="No escalation policies found"
              description="Create an escalation policy to define escalation levels and trigger rules."
              icon={<Siren className="h-8 w-8" aria-hidden="true" />}
            />
          </CardContent>
        </Card>
      )}

      {!isLoading && !error && policies && policies.length > 0 && (
        <div className="space-y-4">
          {policies.map((policy) => (
            <PolicyRow
              key={policy.id}
              policy={policy}
              roles={roles}
              isLoadingRoles={isLoadingRoles}
              canManage={canManage}
              onEdit={() => {
                setEditingPolicy(policy);
                setShowCreate(false);
              }}
              onChanged={() => {
                queryClient.invalidateQueries({ queryKey: ['escalation-policies', organization.id] });
                refetch();
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function PageHeader({
  onCreate,
  canManage,
  isGated = false,
}: {
  onCreate?: () => void;
  canManage?: boolean;
  isGated?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Escalation Policies</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Define escalation levels and trigger rules for incidents.
        </p>
      </div>
      {canManage && onCreate && (
        <Button
          onClick={onCreate}
          disabled={isGated}
          title={isGated ? 'Escalation policies require a plan upgrade (Professional or Enterprise)' : undefined}
          variant={isGated ? 'secondary' : 'primary'}
        >
          {isGated ? <Lock className="w-4 h-4 mr-2" /> : <Plus className="w-4 h-4 mr-2" />}
          New Policy
        </Button>
      )}
    </div>
  );
}

function EscalationWorkflowGuide() {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div className="rounded-[12px] border-[0.5px] border-border bg-card shadow-none overflow-hidden transition-all">
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-center justify-between p-3.5 hover:bg-muted/30 transition-colors text-left focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1"
        aria-expanded={isExpanded}
        aria-controls="escalation-workflow-steps"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-primary/10 border-[0.5px] border-primary/20 flex items-center justify-center text-primary shrink-0">
            <Info className="w-4 h-4" />
          </div>
          <span className="text-sm font-semibold text-foreground">
            How escalation works
          </span>
          <ChevronDown
            className={cn(
              'w-4 h-4 text-muted-foreground transition-transform duration-200',
              isExpanded && 'rotate-180'
            )}
          />
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-500 border-[0.5px] border-emerald-500/25 shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Engine active (Every 60s)
        </span>
      </button>

      {isExpanded && (
        <div id="escalation-workflow-steps" className="px-3.5 pb-3.5 pt-1 border-t border-border/60">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
            <div className="p-3 rounded-[12px] border-[0.5px] border-border bg-muted/20 space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                <Clock className="w-3.5 h-3.5" />
                <span>1. SLA Deadlines</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                SLA Policies define response and resolution time targets for each priority (P1 through P4).
              </p>
            </div>

            <div className="p-3 rounded-[12px] border-[0.5px] border-border bg-muted/20 space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-sky-500">
                <Zap className="w-3.5 h-3.5" />
                <span>2. Automated Monitor</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                The Celery Beat monitor runs periodically, evaluating active incidents against deadlines.
              </p>
            </div>

            <div className="p-3 rounded-[12px] border-[0.5px] border-border bg-muted/20 space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-500">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>3. Breach Detection</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                When a target is missed, <strong>Response SLA Breach</strong> or <strong>Resolution SLA Breach</strong> rules fire.
              </p>
            </div>

            <div className="p-3 rounded-[12px] border-[0.5px] border-border bg-muted/20 space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-rose-500">
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>4. Tiered Escalation</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Levels execute sequentially (Level 1 immediate, Level 2+ delay), alerting Assignees or On-Call Roles.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface PolicyFormProps {
  policy: EscalationPolicy | null;
  onCancel: () => void;
  onSaved: () => void;
}

function PolicyForm({ policy, onCancel, onSaved }: PolicyFormProps) {
  const organization = useCurrentOrganization();
  const queryClient = useQueryClient();
  const [name, setName] = useState(policy?.name ?? '');
  const [description, setDescription] = useState(policy?.description ?? '');
  const [isActive, setIsActive] = useState(policy?.is_active ?? true);
  const [isDefault, setIsDefault] = useState(policy?.is_default ?? false);
  const [autoCreateRules, setAutoCreateRules] = useState(true);
  const [autoCreateLevel1, setAutoCreateLevel1] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organization?.id) return;
    if (!name.trim()) {
      setError('Policy name is required');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      if (policy) {
        await updateEscalationPolicy(organization.id, policy.id, {
          name: name.trim(),
          description: description.trim(),
          is_active: isActive,
          is_default: isDefault,
        });
      } else {
        const newPolicy = await createEscalationPolicy(organization.id, {
          name: name.trim(),
          description: description.trim(),
          is_active: isActive,
          is_default: isDefault,
          auto_create_rules: autoCreateRules,
        });

        // If requested, add initial Level 1 (Assignee immediate)
        if (autoCreateLevel1 && newPolicy?.id) {
          try {
            await createEscalationLevel(organization.id, newPolicy.id, {
              level: 1,
              name: 'First Responders (Assignee)',
              delay_minutes: 0,
              target_type: 'ASSIGNEE',
              target_reference: '',
            });
          } catch (lvlErr) {
            console.error('Failed to auto-create level 1:', lvlErr);
          }
        }
      }
      queryClient.invalidateQueries({ queryKey: ['escalation-policies', organization.id] });
      onSaved();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to save escalation policy'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="rounded-[12px] border-[0.5px] border-border bg-card shadow-none">
      <CardHeader>
        <CardTitle>{policy ? 'Edit Escalation Policy' : 'Create Escalation Policy'}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4" aria-label={policy ? 'Edit escalation policy' : 'Create escalation policy'}>
          {error && (
            <div className="p-3 text-sm rounded-md bg-red-500/10 border border-red-500 text-red-500" role="alert">
              {error}
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="esc-name"
              label="Policy Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Standard Escalation"
              required
              fullWidth
            />
            <Input
              id="esc-desc"
              label="Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional description"
              fullWidth
            />
          </div>
          <div className="flex items-center gap-6">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-border"
              />
              Active
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="rounded border-border"
              />
              Default policy
            </label>
          </div>

          {!policy && (
            <div className="p-3.5 rounded-xl border border-primary/20 bg-primary/5 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
                <ShieldAlert className="w-3.5 h-3.5" />
                Automatic Escalation Setup
              </div>
              <p className="text-xs text-muted-foreground">
                Ensure this policy can immediately escalate incidents when response or resolution targets breach.
              </p>
              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 text-xs cursor-pointer font-medium">
                  <input
                    type="checkbox"
                    checked={autoCreateRules}
                    onChange={(e) => setAutoCreateRules(e.target.checked)}
                    className="rounded border-border"
                  />
                  Auto-create trigger rules for Response SLA Breach &amp; Resolution SLA Breach
                </label>
                <label className="flex items-center gap-2 text-xs cursor-pointer font-medium">
                  <input
                    type="checkbox"
                    checked={autoCreateLevel1}
                    onChange={(e) => setAutoCreateLevel1(e.target.checked)}
                    className="rounded border-border"
                  />
                  Initialize Level 1: Immediate notification to Current Assignee (delay: 0 min)
                </label>
              </div>
            </div>
          )}

          <div className="flex items-center gap-3 pt-2">
            <Button type="submit" isLoading={submitting} disabled={submitting}>
              {policy ? 'Save Changes' : 'Create Policy'}
            </Button>
            <Button type="button" variant="secondary" onClick={onCancel}>
              Cancel
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

interface PolicyRowProps {
  policy: EscalationPolicy;
  roles: Role[];
  isLoadingRoles: boolean;
  canManage: boolean;
  onEdit: () => void;
  onChanged: () => void;
}

function formatConnectorDelay(delayMinutes: number): string {
  if (delayMinutes === 0) return 'Immediate';
  return `after ${delayMinutes}m`;
}

function PolicyRow({ policy, roles, isLoadingRoles, canManage, onEdit, onChanged }: PolicyRowProps) {
  const [addingLevel, setAddingLevel] = useState(false);
  const [editingLevel, setEditingLevel] = useState<EscalationLevel | null>(null);
  const [addingRule, setAddingRule] = useState(false);

  const roleMap = useMemo(() => new Map(roles.map((r) => [r.id, r.name])), [roles]);
  const sortedLevels = useMemo(
    () => [...policy.levels].sort((a, b) => a.level - b.level),
    [policy.levels]
  );

  return (
    <Card className="rounded-[12px] border-[0.5px] border-border bg-card shadow-none">
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <CardTitle className="text-lg">{policy.name}</CardTitle>
              {policy.is_default && <Badge variant="secondary">Default</Badge>}
              {!policy.is_active && <Badge variant="secondary">Inactive</Badge>}
            </div>
            {policy.description && (
              <p className="mt-1 text-sm text-muted-foreground">{policy.description}</p>
            )}
          </div>
          {canManage && (
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setAddingLevel(true);
                  setEditingLevel(null);
                }}
                aria-label={`Add level to ${policy.name}`}
              >
                <Plus className="w-4 h-4 mr-1" /> Add level
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={onEdit}
                aria-label={`Edit ${policy.name}`}
              >
                <Pencil className="w-4 h-4 mr-1" /> Edit
              </Button>
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Levels */}
        <div>
          <div className="mb-3">
            <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wide">
              Levels ({policy.levels.length})
            </h3>
          </div>

          {(addingLevel || editingLevel) && (
            <div className="mb-4">
              <LevelForm
                policyId={policy.id}
                level={editingLevel}
                roles={roles}
                isLoadingRoles={isLoadingRoles}
                nextLevelNumber={(policy.levels.length > 0
                  ? Math.max(...policy.levels.map((l) => l.level))
                  : 0) + 1}
                onCancel={() => {
                  setAddingLevel(false);
                  setEditingLevel(null);
                }}
                onSaved={() => {
                  setAddingLevel(false);
                  setEditingLevel(null);
                  onChanged();
                }}
              />
            </div>
          )}

          {sortedLevels.length > 0 ? (
            /* Horizontal timeline of levels joined by a connector line (stacks vertically on mobile) */
            <div className="flex flex-col md:flex-row md:items-stretch gap-3 md:gap-0 overflow-x-auto pb-2">
              {sortedLevels.map((level, index) => {
                const targetRoleName =
                  level.target_type === 'ROLE'
                    ? (level.target_reference ? roleMap.get(level.target_reference) || 'Role' : 'Role')
                    : 'Current Assignee';

                return (
                  <div
                    key={level.id}
                    className="flex-1 flex flex-col md:flex-row items-stretch md:items-center min-w-[220px]"
                  >
                    {/* Level Node Card */}
                    <div
                      className={cn(
                        'flex-1 flex items-start gap-3 p-3.5 rounded-[12px] border-[0.5px] border-border bg-card shadow-none transition-colors relative min-w-0',
                        canManage && 'hover:border-foreground/40'
                      )}
                    >
                      {/* Numbered Circle */}
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-semibold shrink-0 shadow-none">
                        {level.level}
                      </div>

                      <div className="min-w-0 flex-1">
                        {/* Target role as level title */}
                        <h4 className="font-semibold text-sm text-foreground truncate">
                          {targetRoleName}
                        </h4>
                        {/* Person's name / step name as secondary text */}
                        <p className="text-xs text-muted-foreground truncate mt-0.5">
                          {level.name}
                        </p>
                        {/* Target detail for operational clarity */}
                        <p className="text-[11px] text-muted-foreground/80 mt-1">
                          Target: {formatTarget(level.target_type, level.target_reference, roleMap)}
                        </p>
                      </div>

                      {canManage && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0 shrink-0 text-muted-foreground hover:text-foreground"
                          onClick={() => {
                            setEditingLevel(level);
                            setAddingLevel(false);
                          }}
                          aria-label={`Edit level ${level.level}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>

                    {/* Connector line with delay ("Immediate", "after 2m") */}
                    {index < sortedLevels.length - 1 && (
                      <div className="flex md:flex-row flex-col items-center justify-center my-2 md:my-0 md:px-2 shrink-0">
                        {/* Mobile connector: vertical */}
                        <div className="md:hidden flex flex-col items-center py-1">
                          <div className="w-[1.5px] h-3 bg-border" />
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-muted text-muted-foreground border-[0.5px] border-border">
                            {formatConnectorDelay(sortedLevels[index + 1].delay_minutes)}
                          </span>
                          <div className="w-[1.5px] h-3 bg-border" />
                        </div>

                        {/* Desktop connector: horizontal */}
                        <div className="hidden md:flex items-center gap-1 shrink-0 min-w-[70px]">
                          <div className="h-[1.5px] flex-1 min-w-[12px] bg-border" />
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-muted text-muted-foreground border-[0.5px] border-border shrink-0">
                            {formatConnectorDelay(sortedLevels[index + 1].delay_minutes)}
                          </span>
                          <div className="h-[1.5px] flex-1 min-w-[12px] bg-border" />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No levels configured for this policy.</p>
          )}
        </div>

        {/* Rules */}
        <div className="border-t border-border pt-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wide">
              Trigger Rules ({policy.rules.length})
            </h3>
            {canManage && !addingRule && (
              <Button variant="ghost" size="sm" onClick={() => setAddingRule(true)}>
                <Plus className="w-4 h-4 mr-1" /> Add Rule
              </Button>
            )}
          </div>

          {addingRule && (
            <RuleForm
              policyId={policy.id}
              existingTriggers={policy.rules.map((r) => r.trigger_type)}
              onCancel={() => setAddingRule(false)}
              onSaved={() => {
                setAddingRule(false);
                onChanged();
              }}
            />
          )}

          {policy.rules.length > 0 ? (
            <div className="space-y-2">
              {policy.rules.map((rule) => (
                <div
                  key={rule.id}
                  className="flex items-center justify-between p-3 rounded-[12px] border-[0.5px] border-border bg-card shadow-none text-sm"
                >
                  <span className="font-medium">{rule.trigger_type}</span>
                  <span className={rule.is_active ? 'text-green-600 dark:text-green-400 font-medium' : 'text-muted-foreground'}>
                    {rule.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              No trigger rules configured. Rules determine when escalation triggers.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function formatTarget(targetType: string, ref: string, roleMap?: Map<string, string>): string {
  if (targetType === 'ASSIGNEE') return 'Current Assignee';
  if (targetType === 'ROLE') {
    const roleName = ref ? roleMap?.get(ref) : undefined;
    return roleName ? `Role: ${roleName}` : 'Role';
  }
  return targetType;
}

interface LevelFormProps {
  policyId: string;
  level: EscalationLevel | null;
  nextLevelNumber: number;
  roles?: Role[];
  isLoadingRoles?: boolean;
  onCancel: () => void;
  onSaved: () => void;
}

function LevelForm({
  policyId,
  level,
  nextLevelNumber,
  roles = [],
  isLoadingRoles = false,
  onCancel,
  onSaved,
}: LevelFormProps) {
  const organization = useCurrentOrganization();
  const queryClient = useQueryClient();
  const [levelNum, setLevelNum] = useState(level?.level?.toString() ?? nextLevelNumber.toString());
  const [name, setName] = useState(level?.name ?? '');
  const [delay, setDelay] = useState(level?.delay_minutes?.toString() ?? '0');
  const [targetType, setTargetType] = useState<EscalationLevel['target_type']>(level?.target_type ?? 'ASSIGNEE');
  const [targetReference, setTargetReference] = useState(level?.target_reference ?? '');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const roleOptions: SelectOption[] = useMemo(() => {
    const sorted = [...roles].sort((a, b) => {
      if (a.is_system_role && b.is_system_role) {
        const orderA = SYSTEM_ROLE_ORDER[a.slug] ?? 99;
        const orderB = SYSTEM_ROLE_ORDER[b.slug] ?? 99;
        return orderA - orderB || a.name.localeCompare(b.name);
      }
      if (a.is_system_role) return -1;
      if (b.is_system_role) return 1;
      return a.name.localeCompare(b.name);
    });

    const opts: SelectOption[] = sorted.map((role) => ({
      value: role.id,
      label: role.name,
    }));

    if (targetReference && !opts.some((o) => o.value === targetReference)) {
      opts.unshift({
        value: targetReference,
        label: isLoadingRoles ? 'Loading role...' : 'Selected Role',
      });
    }

    return opts;
  }, [roles, targetReference, isLoadingRoles]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organization?.id) return;
    setError(null);
    const lvl = Number(levelNum);
    const delayMin = Number(delay);
    if (!name.trim()) {
      setError('Level name is required');
      return;
    }
    if (!lvl || lvl < 1) {
      setError('Level number must be a positive integer');
      return;
    }
    if (targetType === 'ROLE' && !targetReference.trim()) {
      setError('Please select a role when target type is Role.');
      return;
    }
    setSubmitting(true);
    try {
      const payloadRef = targetType === 'ROLE' ? targetReference.trim() : '';
      if (level) {
        await updateEscalationLevel(organization.id, policyId, level.id, {
          name: name.trim(),
          delay_minutes: Number.isNaN(delayMin) || delayMin < 0 ? 0 : delayMin,
          target_type: targetType,
          target_reference: payloadRef,
        });
      } else {
        await createEscalationLevel(organization.id, policyId, {
          level: lvl,
          name: name.trim(),
          delay_minutes: Number.isNaN(delayMin) || delayMin < 0 ? 0 : delayMin,
          target_type: targetType,
          target_reference: payloadRef,
        });
      }
      queryClient.invalidateQueries({ queryKey: ['escalation-policies', organization.id] });
      onSaved();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to save escalation level'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 p-3.5 rounded-[12px] border-[0.5px] border-border bg-card shadow-none">
      {error && (
        <div className="p-2 text-sm rounded bg-red-500/10 border border-red-500 text-red-500" role="alert">
          {error}
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <Input
          id={`lvl-num-${policyId}`}
          label="Level #"
          type="number"
          min={1}
          value={levelNum}
          onChange={(e) => setLevelNum(e.target.value)}
          disabled={!!level}
          fullWidth
        />
        <div className="sm:col-span-1">
          <Input
            id={`lvl-name-${policyId}`}
            label="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. First responders"
            fullWidth
          />
        </div>
        <Input
          id={`lvl-delay-${policyId}`}
          label="Delay (min)"
          type="number"
          min={0}
          value={delay}
          onChange={(e) => setDelay(e.target.value)}
          fullWidth
        />
        <div className="grid grid-cols-1 gap-3">
          <Select
            id={`lvl-target-${policyId}`}
            label="Target"
            value={targetType}
            onChange={(e) => {
              const newType = e.target.value as EscalationLevel['target_type'];
              setTargetType(newType);
              if (newType === 'ASSIGNEE') {
                setTargetReference('');
              }
            }}
            options={TARGET_TYPE_OPTIONS}
            fullWidth
          />
          {targetType === 'ROLE' && (
            <Select
              id={`lvl-role-${policyId}`}
              label="Role"
              value={targetReference}
              onChange={(e) => setTargetReference(e.target.value)}
              placeholder={isLoadingRoles ? 'Loading roles...' : 'Select a role'}
              options={roleOptions}
              disabled={isLoadingRoles}
              fullWidth
            />
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button type="submit" isLoading={submitting} disabled={submitting}>Save</Button>
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

interface RuleFormProps {
  policyId: string;
  existingTriggers: string[];
  onCancel: () => void;
  onSaved: () => void;
}

function RuleForm({ policyId, existingTriggers, onCancel, onSaved }: RuleFormProps) {
  const organization = useCurrentOrganization();
  const queryClient = useQueryClient();
  const [triggerType, setTriggerType] = useState('RESPONSE_BREACH');
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const options = TRIGGER_OPTIONS.map((opt) => ({
    ...opt,
    disabled: existingTriggers.includes(opt.value),
  }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organization?.id) return;
    setError(null);
    setSubmitting(true);
    try {
      await createEscalationRule(organization.id, policyId, {
        trigger_type: triggerType as 'RESPONSE_BREACH' | 'RESOLUTION_BREACH',
        is_active: isActive,
      });
      queryClient.invalidateQueries({ queryKey: ['escalation-policies', organization.id] });
      onSaved();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to save rule'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 p-3.5 rounded-[12px] border-[0.5px] border-border bg-card shadow-none">
      {error && (
        <div className="p-2 text-sm rounded bg-red-500/10 border border-red-500 text-red-500" role="alert">
          {error}
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Select
          id={`rule-trigger-${policyId}`}
          label="Trigger Type"
          value={triggerType}
          onChange={(e) => setTriggerType(e.target.value)}
          options={options}
          fullWidth
        />
        <div className="flex items-end pb-1">
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-border"
            />
            Active
          </label>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button type="submit" isLoading={submitting} disabled={submitting}>Add Rule</Button>
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
