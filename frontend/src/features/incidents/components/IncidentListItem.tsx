/**
 * IncidentListItem component.
 * 
 * Displays a single incident in the list view.
 * Shows key information: title, status, priority, category, assignee, timestamps.
 * Supports multi-select checkbox for bulk operations.
 */

import type { Incident } from '../types/incident.types';
import { IncidentStatusBadge } from './IncidentStatusBadge';
import { IncidentPriorityBadge } from './IncidentPriorityBadge';
import { IncidentCategory } from './IncidentCategory';
import { IncidentAssignee } from './IncidentAssignee';
import { formatDate } from '../utils/incidentUtils';
import { ChevronRight } from 'lucide-react';

interface IncidentListItemProps {
  incident: Incident;
  onClick: () => void;
  isSelected?: boolean;
  onToggleSelect?: (e: React.MouseEvent) => void;
  className?: string;
}

export function IncidentListItem({
  incident,
  onClick,
  isSelected = false,
  onToggleSelect,
  className = '',
}: IncidentListItemProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left p-4 rounded-lg border border-border bg-card hover:bg-accent/40 transition-colors cursor-pointer ${
        isSelected ? 'border-primary/50 bg-primary/5' : ''
      } ${className}`}
      aria-label={`View incident ${incident.incident_number}: ${incident.title}`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          {onToggleSelect && (
            <div
              className="pt-0.5"
              onClick={(e) => {
                e.stopPropagation();
              }}
            >
              <input
                type="checkbox"
                checked={isSelected}
                onChange={() => {}}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSelect(e);
                }}
                className="w-4 h-4 rounded border-border text-primary focus:ring-primary cursor-pointer shrink-0 accent-primary"
                aria-label={`Select incident ${incident.incident_number}`}
              />
            </div>
          )}

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <span className="text-sm font-mono text-muted-foreground">
                {incident.incident_number}
              </span>
              <IncidentStatusBadge status={incident.status} />
              <IncidentPriorityBadge priority={incident.priority} />
              {incident.merged_into_id && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-500/10 text-amber-500 border border-amber-500/30">
                  Merged
                </span>
              )}
            </div>
            
            <h3 className="text-base font-semibold text-foreground mb-1 truncate">
              {incident.title}
            </h3>
            
            <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <IncidentCategory category={incident.category} />
              <IncidentAssignee assignee={incident.assignee} />
            </div>
          </div>
        </div>
        
        <div className="flex flex-col items-end gap-2 shrink-0">
          <span className="text-xs text-muted-foreground">
            {formatDate(incident.created_at)}
          </span>
          <ChevronRight className="w-5 h-5 text-muted-foreground" />
        </div>
      </div>
    </button>
  );
}
