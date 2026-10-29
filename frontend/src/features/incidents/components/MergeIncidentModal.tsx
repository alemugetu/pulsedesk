import { useState } from 'react';
import { GitMerge, X, AlertTriangle, AlertCircle, Check } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Loading } from '../../../components/ui/Loading';
import { useIncidents } from '../hooks/useIncidents';
import { useMergeIncidents } from '../hooks/useMergeIncidents';
import { IncidentStatusBadge } from './IncidentStatusBadge';
import { IncidentPriorityBadge } from './IncidentPriorityBadge';
import type { Incident } from '../types/incident.types';

interface MergeIncidentModalProps {
  primaryIncident: Incident;
  isOpen: boolean;
  onClose: () => void;
}

export function MergeIncidentModal({
  primaryIncident,
  isOpen,
  onClose,
}: MergeIncidentModalProps) {
  const { data: incidentData, isLoading } = useIncidents({ page: 1 });
  const { mergeIncidentsAsync, isMerging } = useMergeIncidents();

  const [selectedIncidentIds, setSelectedIncidentIds] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [searchFilter, setSearchFilter] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const incidents = incidentData?.results ?? [];
  // Exclude primary incident, closed incidents, and already merged incidents
  const candidates = incidents.filter(
    (inc) =>
      inc.id !== primaryIncident.id &&
      !inc.merged_into_id &&
      inc.status !== 'CLOSED' &&
      (searchFilter
        ? inc.incident_number.toLowerCase().includes(searchFilter.toLowerCase()) ||
          inc.title.toLowerCase().includes(searchFilter.toLowerCase())
        : true)
  );

  const toggleSelect = (id: string) => {
    setSelectedIncidentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleMerge = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (selectedIncidentIds.length === 0) {
      setError('Select at least one secondary incident to merge.');
      return;
    }

    try {
      await mergeIncidentsAsync({
        incidentId: primaryIncident.id,
        data: {
          secondary_incident_ids: selectedIncidentIds,
          reason: reason.trim(),
        },
      });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to merge incidents.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="merge-modal-title"
    >
      <div className="relative w-full max-w-xl rounded-2xl border border-border bg-card p-6 shadow-2xl text-foreground">
        <div className="flex items-center justify-between pb-4 border-b border-border">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <GitMerge className="w-5 h-5" />
            </div>
            <div>
              <h2 id="merge-modal-title" className="text-lg font-semibold">
                Merge Incidents
              </h2>
              <p className="text-xs text-muted-foreground">
                Consolidate duplicate reports into {primaryIncident.incident_number}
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

        {/* Warning Callout */}
        <div className="mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-xs flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold">Irreversible Consolidation Action</p>
            <p className="text-muted-foreground text-[11px] leading-relaxed">
              Merged incidents will be automatically <strong>CLOSED</strong>, marked as duplicates, and their watchers will be transferred to <strong>{primaryIncident.incident_number}</strong>.
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleMerge} className="mt-4 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-sm font-medium text-foreground">
                Select Incidents to Merge ({selectedIncidentIds.length} selected)
              </label>
            </div>

            <Input
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Filter by title or incident number..."
              fullWidth
              className="mb-2"
            />

            <div className="max-h-52 overflow-y-auto rounded-xl border border-border p-2 space-y-1.5 bg-muted/20">
              {isLoading ? (
                <div className="py-6 flex justify-center">
                  <Loading size="sm" />
                </div>
              ) : candidates.length === 0 ? (
                <div className="py-6 text-center text-xs text-muted-foreground">
                  No eligible active incidents found to merge.
                </div>
              ) : (
                candidates.map((inc) => {
                  const isChecked = selectedIncidentIds.includes(inc.id);
                  return (
                    <div
                      key={inc.id}
                      onClick={() => toggleSelect(inc.id)}
                      className={`flex items-center justify-between p-2 rounded-lg border cursor-pointer transition-all ${
                        isChecked
                          ? 'border-primary bg-primary/10 shadow-xs'
                          : 'border-border/60 hover:border-border hover:bg-card'
                      }`}
                      data-testid={`merge-candidate-${inc.id}`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                            isChecked
                              ? 'bg-primary border-primary text-primary-foreground'
                              : 'border-muted-foreground/40'
                          }`}
                        >
                          {isChecked && <Check className="w-3 h-3" />}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-foreground">
                              {inc.incident_number}
                            </span>
                            <IncidentStatusBadge status={inc.status} />
                            <IncidentPriorityBadge priority={inc.priority} />
                          </div>
                          <p className="text-xs text-muted-foreground truncate max-w-sm">
                            {inc.title}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div>
            <label className="text-sm font-medium leading-none text-foreground block mb-1.5">
              Merge Reason (Optional)
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              placeholder="e.g., Duplicate notification of same customer-reported outage"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-4 border-t border-border mt-6">
            <Button type="button" variant="outline" onClick={onClose} disabled={isMerging}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isMerging || selectedIncidentIds.length === 0}
            >
              {isMerging
                ? 'Merging...'
                : `Merge ${selectedIncidentIds.length} Incident${selectedIncidentIds.length === 1 ? '' : 's'}`}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
