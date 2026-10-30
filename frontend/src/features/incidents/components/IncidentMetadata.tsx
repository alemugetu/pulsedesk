/**
 * IncidentMetadata component.
 * 
 * Displays incident metadata: reporter, assignee, category, timestamps.
 */

import type { Incident } from '../types/incident.types';
import { IncidentCategory } from './IncidentCategory';
import { IncidentAssignee } from './IncidentAssignee';
import { formatDateTime } from '../utils/incidentUtils';
import { Calendar, User, Sparkles } from 'lucide-react';

interface IncidentMetadataProps {
  incident: Incident;
  className?: string;
}

export function IncidentMetadata({ incident, className = '' }: IncidentMetadataProps) {
  const customFieldEntries = Object.entries(incident.custom_fields || {}).filter(
    ([, val]) => val !== undefined && val !== null && val !== ''
  );

  return (
    <div className={`space-y-3 text-sm ${className}`}>
      <div className="flex items-center gap-2 text-muted-foreground">
        <User className="w-4 h-4" />
        <span>Created by: <span className="font-medium text-foreground">{incident.reporter?.email || 'Unknown'}</span></span>
      </div>
      
      <div className="flex items-center gap-2">
        <IncidentAssignee assignee={incident.assignee} />
      </div>
      
      <div className="flex items-center gap-2">
        <IncidentCategory category={incident.category} />
      </div>
      
      <div className="flex items-center gap-2 text-muted-foreground">
        <Calendar className="w-4 h-4" />
        <span>Created: {formatDateTime(incident.created_at)}</span>
      </div>
      
      {incident.updated_at !== incident.created_at && (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Calendar className="w-4 h-4" />
          <span>Updated: {formatDateTime(incident.updated_at)}</span>
        </div>
      )}
      
      {incident.resolved_at && (
        <div className="flex items-center gap-2 text-green-400">
          <Calendar className="w-4 h-4" />
          <span>Resolved: {formatDateTime(incident.resolved_at)}</span>
        </div>
      )}

      {customFieldEntries.length > 0 && (
        <div className="pt-3 border-t border-border/60 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>Custom Fields</span>
          </div>
          <div className="space-y-1.5 pl-1">
            {customFieldEntries.map(([key, val]) => (
              <div key={key} className="flex items-center justify-between gap-2 text-xs">
                <span className="text-muted-foreground capitalize">{key.replace(/_/g, ' ')}:</span>
                <span className="font-medium text-foreground bg-muted/50 px-2 py-0.5 rounded-sm">
                  {typeof val === 'boolean' ? (val ? 'Yes' : 'No') : String(val)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
