/**
 * IncidentList component.
 * 
 * Displays a list of incidents with loading, empty, and error states.
 * Integrates with search, filters, pagination, and multi-selection.
 */

import type { Incident } from '../types/incident.types';
import { IncidentListItem } from './IncidentListItem';
import { Loading } from '../../../components/ui/Loading';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';

interface IncidentListProps {
  incidents: Incident[];
  isLoading: boolean;
  error: string | null;
  onIncidentClick: (incident: Incident) => void;
  selectedIds?: string[];
  onToggleSelect?: (id: string) => void;
  onSelectAll?: (selectAll: boolean) => void;
  className?: string;
}

export function IncidentList({
  incidents,
  isLoading,
  error,
  onIncidentClick,
  selectedIds = [],
  onToggleSelect,
  onSelectAll,
  className = '',
}: IncidentListProps) {
  if (isLoading) {
    return (
      <div className={`flex justify-center py-12 ${className}`}>
        <Loading size="lg" />
      </div>
    );
  }

  if (error) {
    return (
      <div className={`py-12 ${className}`}>
        <ErrorState
          title="Failed to load incidents"
          description={error}
        />
      </div>
    );
  }

  if (incidents.length === 0) {
    return (
      <div className={`py-12 ${className}`}>
        <EmptyState
          title="No incidents found"
          description="There are no incidents matching your current filters."
        />
      </div>
    );
  }

  const allSelected = incidents.length > 0 && incidents.every((inc) => selectedIds.includes(inc.id));
  const someSelected = incidents.some((inc) => selectedIds.includes(inc.id));

  return (
    <div className={`space-y-2 ${className}`}>
      {onSelectAll && (
        <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-muted/40 border border-border text-xs text-muted-foreground">
          <label className="flex items-center gap-2 cursor-pointer font-medium select-none text-foreground">
            <input
              type="checkbox"
              checked={allSelected}
              ref={(el) => {
                if (el) {
                  el.indeterminate = someSelected && !allSelected;
                }
              }}
              onChange={(e) => onSelectAll(e.target.checked)}
              className="w-4 h-4 rounded border-border text-primary focus:ring-primary cursor-pointer accent-primary"
            />
            <span>Select all on page ({incidents.length})</span>
          </label>
          {selectedIds.length > 0 && (
            <span className="font-semibold text-primary">
              {selectedIds.length} incident{selectedIds.length > 1 ? 's' : ''} selected
            </span>
          )}
        </div>
      )}

      {incidents.map((incident) => (
        <IncidentListItem
          key={incident.id}
          incident={incident}
          onClick={() => onIncidentClick(incident)}
          isSelected={selectedIds.includes(incident.id)}
          onToggleSelect={onToggleSelect ? () => onToggleSelect(incident.id) : undefined}
        />
      ))}
    </div>
  );
}
