/**
 * CustomFieldsSettingsCard component.
 * 
 * Provides Organization Admins with full management of custom incident metadata fields:
 * - List active & inactive custom fields
 * - Create new fields (Text, Number, Boolean, Dropdown, Date)
 * - Toggle active/inactive status
 * - Delete unused custom fields
 */

import { useState } from 'react';
import { Sparkles, Plus, Trash2, CheckCircle2, XCircle, AlertCircle, X } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { useCustomFields } from '../../incidents/hooks/useCustomFields';
import type { CustomFieldType, CreateCustomFieldRequest } from '../../incidents/types/incident.types';

interface CustomFieldsSettingsCardProps {
  canManage: boolean;
}

const FIELD_TYPE_OPTIONS = [
  { value: 'TEXT', label: 'Single-line Text' },
  { value: 'NUMBER', label: 'Numeric Value' },
  { value: 'DROPDOWN', label: 'Single-choice Dropdown' },
  { value: 'BOOLEAN', label: 'Boolean (Toggle / Checkbox)' },
  { value: 'DATE', label: 'Date' },
];

export function CustomFieldsSettingsCard({ canManage }: CustomFieldsSettingsCardProps) {
  const {
    customFields,
    isLoading,
    createCustomField,
    isCreating,
    updateCustomField,
    deleteCustomField,
  } = useCustomFields();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [fieldKey, setFieldKey] = useState('');
  const [fieldType, setFieldType] = useState<CustomFieldType>('TEXT');
  const [optionsStr, setOptionsStr] = useState('');
  const [isRequired, setIsRequired] = useState(false);
  const [defaultValue, setDefaultValue] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);

  const resetModal = () => {
    setName('');
    setFieldKey('');
    setFieldType('TEXT');
    setOptionsStr('');
    setIsRequired(false);
    setDefaultValue('');
    setModalError(null);
    setIsModalOpen(false);
  };

  const handleNameChange = (val: string) => {
    setName(val);
    if (!fieldKey || fieldKey === name.toLowerCase().replace(/[^a-z0-9_]/g, '_')) {
      setFieldKey(val.toLowerCase().trim().replace(/[^a-z0-9_]/g, '_'));
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setModalError('Field label is required');
      return;
    }
    const cleanKey = (fieldKey.trim() || name.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_'));

    const options = fieldType === 'DROPDOWN'
      ? optionsStr.split(',').map((s) => s.trim()).filter(Boolean)
      : undefined;

    if (fieldType === 'DROPDOWN' && (!options || options.length === 0)) {
      setModalError('Please specify at least one option for the dropdown (comma separated)');
      return;
    }

    try {
      const payload: CreateCustomFieldRequest = {
        name: name.trim(),
        field_key: cleanKey,
        field_type: fieldType,
        is_required: isRequired,
        default_value: defaultValue.trim() || null,
        ...(options ? { options } : {}),
      };

      await createCustomField(payload);
      resetModal();
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Failed to create custom field');
    }
  };

  const handleToggleActive = async (fieldId: string, currentActive: boolean) => {
    try {
      await updateCustomField({ fieldId, data: { is_active: !currentActive } });
    } catch {
      // Handled by TanStack mutation
    }
  };

  const handleDelete = async (fieldId: string, fieldName: string) => {
    if (!window.confirm(`Are you sure you want to delete custom field "${fieldName}"?`)) {
      return;
    }
    try {
      await deleteCustomField(fieldId);
    } catch {
      // Handled by TanStack mutation
    }
  };

  return (
    <Card className="border-border bg-card">
      <CardHeader className="flex flex-row items-center justify-between pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-500" />
            <CardTitle className="text-xl">Custom Incident Fields</CardTitle>
          </div>
          <CardDescription className="mt-1">
            Define organizational attributes and metadata attached to operational tickets.
          </CardDescription>
        </div>
        {canManage && (
          <Button
            onClick={() => setIsModalOpen(true)}
            size="sm"
            className="gap-1.5"
            data-testid="add-custom-field-button"
          >
            <Plus className="w-4 h-4" />
            <span>Add Field</span>
          </Button>
        )}
      </CardHeader>

      <CardContent>
        {isLoading ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            Loading custom field definitions...
          </div>
        ) : customFields.length === 0 ? (
          <div className="py-10 text-center border border-dashed rounded-xl border-border bg-muted/20">
            <Sparkles className="w-8 h-8 text-muted-foreground/60 mx-auto mb-2" />
            <p className="text-sm font-semibold text-foreground">No Custom Fields Configured</p>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
              Custom fields let you capture environment names, customer identifiers, or service tiers on incidents.
            </p>
            {canManage && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsModalOpen(true)}
                className="mt-4 gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Create Your First Field</span>
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wider text-muted-foreground border-b border-border bg-muted/30">
                <tr>
                  <th className="py-3 px-4">Field Name</th>
                  <th className="py-3 px-4">Key</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Required</th>
                  <th className="py-3 px-4">Status</th>
                  {canManage && <th className="py-3 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {customFields.map((field) => (
                  <tr key={field.id} className="hover:bg-muted/20 transition-colors">
                    <td className="py-3 px-4 font-medium text-foreground">{field.name}</td>
                    <td className="py-3 px-4 font-mono text-xs text-muted-foreground">
                      {field.field_key}
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant="outline" className="text-xs">
                        {field.field_type}
                      </Badge>
                    </td>
                    <td className="py-3 px-4">
                      {field.is_required ? (
                        <Badge variant="destructive" className="text-2xs">Required</Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">Optional</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {field.is_active ? (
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
                          onClick={() => handleToggleActive(field.id, field.is_active)}
                        >
                          {field.is_active ? 'Deactivate' : 'Activate'}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                          onClick={() => handleDelete(field.id, field.name)}
                          aria-label={`Delete ${field.name}`}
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

        {/* Create Field Modal */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-card border border-border rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-border">
                <h3 className="text-lg font-bold text-foreground">Add Custom Field</h3>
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
                    label="Field Name"
                    value={name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="e.g. Impacted Region, Customer Tier"
                    required
                    fullWidth
                  />
                </div>

                <div>
                  <Input
                    label="Identifier Key (JSON Property)"
                    value={fieldKey}
                    onChange={(e) => setFieldKey(e.target.value)}
                    placeholder="e.g. impacted_region"
                    required
                    fullWidth
                  />
                  <p className="text-2xs text-muted-foreground mt-1">Lowercase alphanumeric with underscores.</p>
                </div>

                <div>
                  <Select
                    label="Field Type"
                    value={fieldType}
                    onChange={(e) => setFieldType(e.target.value as CustomFieldType)}
                    options={FIELD_TYPE_OPTIONS}
                    fullWidth
                  />
                </div>

                {fieldType === 'DROPDOWN' && (
                  <div>
                    <Input
                      label="Dropdown Options (comma separated)"
                      value={optionsStr}
                      onChange={(e) => setOptionsStr(e.target.value)}
                      placeholder="US-East, US-West, EU-Central"
                      fullWidth
                    />
                  </div>
                )}

                <div>
                  <Input
                    label="Default Value (optional)"
                    value={defaultValue}
                    onChange={(e) => setDefaultValue(e.target.value)}
                    placeholder="Default fallback value"
                    fullWidth
                  />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    id="is-required-toggle"
                    type="checkbox"
                    checked={isRequired}
                    onChange={(e) => setIsRequired(e.target.checked)}
                    className="h-4 w-4 rounded border-input text-primary focus:ring-primary"
                  />
                  <label htmlFor="is-required-toggle" className="text-sm font-medium text-foreground cursor-pointer">
                    Required on incident creation
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2 pt-4 border-t border-border">
                  <Button type="button" variant="outline" onClick={resetModal} disabled={isCreating}>
                    Cancel
                  </Button>
                  <Button type="submit" isLoading={isCreating}>
                    Save Field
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
