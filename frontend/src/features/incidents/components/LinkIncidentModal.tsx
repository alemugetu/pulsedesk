import { useState } from 'react';
import { Link2, X, AlertCircle } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Select, type SelectOption } from '../../../components/ui/Select';
import { useIncidents } from '../hooks/useIncidents';
import type { Incident, RelationshipType } from '../types/incident.types';

interface LinkIncidentModalProps {
  currentIncident: Incident;
  isOpen: boolean;
  onClose: () => void;
  onLink: (targetIncidentId: string, relationshipType: RelationshipType) => Promise<unknown>;
  isLinking?: boolean;
}

const RELATIONSHIP_OPTIONS: SelectOption[] = [
  { value: 'RELATES_TO', label: 'Relates to' },
  { value: 'BLOCKS', label: 'Blocks' },
  { value: 'IS_BLOCKED_BY', label: 'Is blocked by' },
  { value: 'DUPLICATE_OF', label: 'Duplicate of' },
  { value: 'CAUSED_BY', label: 'Caused by' },
  { value: 'CAUSES', label: 'Causes' },
];

export function LinkIncidentModal({
  currentIncident,
  isOpen,
  onClose,
  onLink,
  isLinking = false,
}: LinkIncidentModalProps) {
  const { data: incidentData, isLoading } = useIncidents({ page: 1 });
  const [targetIncidentId, setTargetIncidentId] = useState('');
  const [relationshipType, setRelationshipType] = useState<RelationshipType>('RELATES_TO');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const incidents = incidentData?.results ?? [];
  const candidateIncidents = incidents.filter(
    (inc) => inc.id !== currentIncident.id
  );

  const incidentOptions: SelectOption[] = [
    { value: '', label: isLoading ? 'Loading incidents...' : 'Select an incident to link' },
    ...candidateIncidents.map((inc) => ({
      value: inc.id,
      label: `${inc.incident_number} — ${inc.title} (${inc.status})`,
    })),
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!targetIncidentId) {
      setError('Please select an incident to link.');
      return;
    }

    try {
      await onLink(targetIncidentId, relationshipType);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to link incident.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="link-modal-title"
    >
      <div className="relative w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-2xl text-foreground">
        <div className="flex items-center justify-between pb-4 border-b border-border">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <Link2 className="w-5 h-5" />
            </div>
            <div>
              <h2 id="link-modal-title" className="text-lg font-semibold">
                Link Incident
              </h2>
              <p className="text-xs text-muted-foreground">
                Connect {currentIncident.incident_number} with another incident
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

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <Select
            label="Relationship Type"
            value={relationshipType}
            options={RELATIONSHIP_OPTIONS}
            onChange={(e) => setRelationshipType(e.target.value as RelationshipType)}
            fullWidth
          />

          <Select
            label="Target Incident"
            value={targetIncidentId}
            options={incidentOptions}
            onChange={(e) => setTargetIncidentId(e.target.value)}
            disabled={isLoading}
            fullWidth
            required
          />

          <div className="flex items-center justify-end gap-2 pt-4 border-t border-border mt-6">
            <Button type="button" variant="outline" onClick={onClose} disabled={isLinking}>
              Cancel
            </Button>
            <Button type="submit" disabled={isLinking || !targetIncidentId}>
              {isLinking ? 'Linking...' : 'Link Incident'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
