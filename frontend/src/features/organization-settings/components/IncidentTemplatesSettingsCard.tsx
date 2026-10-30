/**
 * IncidentTemplatesSettingsCard component.
 * 
 * Provides Organization Admins with management of reusable incident templates:
 * - List active and inactive templates
 * - Create new templates with title patterns, default priorities, and categories
 * - Activate/deactivate templates
 * - Delete templates
 */

import { useState } from 'react';
import { Bookmark, Plus, Trash2, CheckCircle2, XCircle, AlertCircle, X } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { useIncidentTemplates } from '../../incidents/hooks/useIncidentTemplates';
import { useIncidentCategories } from '../../incidents/hooks/useIncidentCategories';
import { useCurrentOrganization } from '../../organizations/context/organizationContextDef';
import type { IncidentPriority, CreateTemplateRequest } from '../../incidents/types/incident.types';

interface IncidentTemplatesSettingsCardProps {
  canManage: boolean;
}

const PRIORITY_OPTIONS = [
  { value: 'P1', label: 'P1 — Critical' },
  { value: 'P2', label: 'P2 — High' },
  { value: 'P3', label: 'P3 — Medium' },
  { value: 'P4', label: 'P4 — Low' },
];

export function IncidentTemplatesSettingsCard({ canManage }: IncidentTemplatesSettingsCardProps) {
  const organization = useCurrentOrganization();
  const {
    templates,
    isLoading,
    createTemplate,
    isCreating,
    updateTemplate,
    deleteTemplate,
  } = useIncidentTemplates();

  const { data: categories = [] } = useIncidentCategories(organization?.id || '', true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [titlePattern, setTitlePattern] = useState('');
  const [incidentDescription, setIncidentDescription] = useState('');
  const [defaultPriority, setDefaultPriority] = useState<IncidentPriority>('P3');
  const [categoryId, setCategoryId] = useState<string>('');
  const [modalError, setModalError] = useState<string | null>(null);

  const resetModal = () => {
    setName('');
    setDescription('');
    setTitlePattern('');
    setIncidentDescription('');
    setDefaultPriority('P3');
    setCategoryId('');
    setModalError(null);
    setIsModalOpen(false);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setModalError('Template name is required');
      return;
    }

    try {
      const payload: CreateTemplateRequest = {
        name: name.trim(),
        description: description.trim() || undefined,
        title_pattern: titlePattern.trim() || undefined,
        incident_description: incidentDescription.trim() || undefined,
        default_priority: defaultPriority,
        category_id: categoryId || null,
        is_active: true,
      };

      await createTemplate(payload);
      resetModal();
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Failed to create incident template');
    }
  };

  const handleToggleActive = async (templateId: string, currentActive: boolean) => {
    try {
      await updateTemplate({ templateId, data: { is_active: !currentActive } });
    } catch {
      // Handled by TanStack mutation
    }
  };

  const handleDelete = async (templateId: string, templateName: string) => {
    if (!window.confirm(`Are you sure you want to delete template "${templateName}"?`)) {
      return;
    }
    try {
      await deleteTemplate(templateId);
    } catch {
      // Handled by TanStack mutation
    }
  };

  return (
    <Card className="border-border bg-card">
      <CardHeader className="flex flex-row items-center justify-between pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Bookmark className="w-5 h-5 text-primary" />
            <CardTitle className="text-xl">Reusable Incident Templates</CardTitle>
          </div>
          <CardDescription className="mt-1">
            Standardize incident reporting with pre-filled title patterns, classifications, and descriptions.
          </CardDescription>
        </div>
        {canManage && (
          <Button
            onClick={() => setIsModalOpen(true)}
            size="sm"
            className="gap-1.5"
            data-testid="add-template-button"
          >
            <Plus className="w-4 h-4" />
            <span>New Template</span>
          </Button>
        )}
      </CardHeader>

      <CardContent>
        {isLoading ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            Loading incident templates...
          </div>
        ) : templates.length === 0 ? (
          <div className="py-10 text-center border border-dashed rounded-xl border-border bg-muted/20">
            <Bookmark className="w-8 h-8 text-muted-foreground/60 mx-auto mb-2" />
            <p className="text-sm font-semibold text-foreground">No Incident Templates Configured</p>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
              Templates save time during major incidents by giving triage agents ready-to-use runbook templates.
            </p>
            {canManage && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsModalOpen(true)}
                className="mt-4 gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Create Your First Template</span>
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wider text-muted-foreground border-b border-border bg-muted/30">
                <tr>
                  <th className="py-3 px-4">Template Name</th>
                  <th className="py-3 px-4">Title Pattern</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Status</th>
                  {canManage && <th className="py-3 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {templates.map((tpl) => (
                  <tr key={tpl.id} className="hover:bg-muted/20 transition-colors">
                    <td className="py-3 px-4 font-medium text-foreground">
                      <div>
                        <span>{tpl.name}</span>
                        {tpl.description && (
                          <p className="text-xs text-muted-foreground line-clamp-1">{tpl.description}</p>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-muted-foreground truncate max-w-xs">
                      {tpl.title_pattern || '—'}
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant="outline" className="text-xs">
                        {tpl.default_priority}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-xs text-muted-foreground">
                      {tpl.category?.name || 'Unassigned'}
                    </td>
                    <td className="py-3 px-4">
                      {tpl.is_active ? (
                        <span className="inline-flex items-center gap-1 text-xs text-emerald-500 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Active</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground font-medium">
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Inactive</span>
                        </span>
                      )}
                    </td>
                    {canManage && (
                      <td className="py-3 px-4 text-right space-x-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 px-2 text-xs"
                          onClick={() => handleToggleActive(tpl.id, tpl.is_active)}
                        >
                          {tpl.is_active ? 'Deactivate' : 'Activate'}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                          onClick={() => handleDelete(tpl.id, tpl.name)}
                          aria-label={`Delete ${tpl.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Create Template Modal */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-card border border-border rounded-xl shadow-xl max-w-lg w-full p-6 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-border">
                <h3 className="text-lg font-bold text-foreground">Create Incident Template</h3>
                <button
                  type="button"
                  onClick={resetModal}
                  className="p-1 rounded-md text-muted-foreground hover:text-foreground"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {modalError && (
                <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <form onSubmit={handleCreate} className="space-y-4 text-sm">
                <div>
                  <Input
                    label="Template Name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Major Payment Gateway Degradation"
                    required
                    fullWidth
                  />
                </div>

                <div>
                  <Input
                    label="Template Purpose / Notes"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Brief guidance for agents when this template should be used"
                    fullWidth
                  />
                </div>

                <div>
                  <Input
                    label="Default Title Pattern"
                    value={titlePattern}
                    onChange={(e) => setTitlePattern(e.target.value)}
                    placeholder="e.g. [OUTAGE] Payment Gateway Failure in {region}"
                    fullWidth
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Select
                      label="Default Priority"
                      value={defaultPriority}
                      onChange={(e) => setDefaultPriority(e.target.value as IncidentPriority)}
                      options={PRIORITY_OPTIONS}
                      fullWidth
                    />
                  </div>
                  <div>
                    <Select
                      label="Category"
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      options={[
                        { value: '', label: 'None (Unassigned)' },
                        ...categories.map((c) => ({ value: c.id, label: c.name })),
                      ]}
                      fullWidth
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="tpl-body" className="block text-sm font-medium text-foreground mb-1">
                    Pre-filled Incident Description Body
                  </label>
                  <textarea
                    id="tpl-body"
                    value={incidentDescription}
                    onChange={(e) => setIncidentDescription(e.target.value)}
                    placeholder="Provide standard triage sections (Symptoms, Customer Impact, Steps taken, Rollback plan)..."
                    rows={4}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-4 border-t border-border">
                  <Button type="button" variant="outline" onClick={resetModal} disabled={isCreating}>
                    Cancel
                  </Button>
                  <Button type="submit" isLoading={isCreating}>
                    Save Template
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
