/**
 * CloneIncidentModal component.
 * 
 * Dialog allowing users to clone an existing incident with customizable
 * title, description, priority, category, and assignee retention.
 */

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, X, AlertCircle } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Select, type SelectOption } from '../../../components/ui/Select';
import { useCloneIncident } from '../hooks/useCloneIncident';
import { useIncidentCategories } from '../hooks/useIncidentCategories';
import { useCurrentOrganization } from '../../organizations/context/organizationContextDef';
import type { Incident, IncidentPriority } from '../types/incident.types';

interface CloneIncidentModalProps {
  incident: Incident;
  isOpen: boolean;
  onClose: () => void;
}

const PRIORITY_OPTIONS: SelectOption[] = [
  { value: 'P1', label: 'P1 — Critical' },
  { value: 'P2', label: 'P2 — High' },
  { value: 'P3', label: 'P3 — Medium' },
  { value: 'P4', label: 'P4 — Low' },
];

export function CloneIncidentModal({
  incident,
  isOpen,
  onClose,
}: CloneIncidentModalProps) {
  const navigate = useNavigate();
  const organization = useCurrentOrganization();
  const { data: categories = [] } = useIncidentCategories(organization?.id || '', true);
  const { cloneIncidentAsync, isCloning } = useCloneIncident();

  const [title, setTitle] = useState(`Clone: ${incident.title}`);
  const [description, setDescription] = useState(incident.description || '');
  const [priority, setPriority] = useState<IncidentPriority>(incident.priority);
  const [categoryId, setCategoryId] = useState<string>(incident.category?.id || '');
  const [copyAssignee, setCopyAssignee] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const categoryOptions: SelectOption[] = [
    { value: '', label: 'None (Uncategorized)' },
    ...categories.map((c) => ({ value: c.id, label: c.name })),
  ];

  const handleClone = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Incident title is required.');
      return;
    }

    try {
      const cloned = await cloneIncidentAsync({
        incidentId: incident.id,
        data: {
          title: title.trim(),
          description: description.trim(),
          priority,
          category_id: categoryId || null,
          copy_assignee: copyAssignee,
        },
      });

      onClose();
      navigate(`/app/incidents/${cloned.id}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to clone incident.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="clone-modal-title"
    >
      <div className="relative w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-2xl text-foreground">
        <div className="flex items-center justify-between pb-4 border-b border-border">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <Copy className="w-5 h-5" />
            </div>
            <div>
              <h2 id="clone-modal-title" className="text-lg font-semibold">
                Clone Incident
              </h2>
              <p className="text-xs text-muted-foreground">
                Duplicate from {incident.incident_number}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleClone} className="mt-4 space-y-4">
          <Input
            label="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Incident title"
            required
            fullWidth
          />

          <div>
            <label className="text-sm font-medium leading-none text-foreground block mb-1.5">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              placeholder="Incident description"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Priority"
              value={priority}
              options={PRIORITY_OPTIONS}
              onChange={(e) => setPriority(e.target.value as IncidentPriority)}
              fullWidth
            />

            <Select
              label="Category"
              value={categoryId}
              options={categoryOptions}
              onChange={(e) => setCategoryId(e.target.value)}
              fullWidth
            />
          </div>

          {incident.assignee && (
            <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={copyAssignee}
                onChange={(e) => setCopyAssignee(e.target.checked)}
                className="w-4 h-4 rounded border-border text-primary focus:ring-primary cursor-pointer accent-primary"
              />
              <span>
                Copy current assignee ({incident.assignee.user.email})
              </span>
            </label>
          )}

          <div className="flex items-center justify-end gap-2 pt-4 border-t border-border mt-6">
            <Button type="button" variant="outline" onClick={onClose} disabled={isCloning}>
              Cancel
            </Button>
            <Button type="submit" disabled={isCloning}>
              {isCloning ? 'Cloning...' : 'Clone Incident'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
