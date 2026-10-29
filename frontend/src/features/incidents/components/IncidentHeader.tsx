/**
 * IncidentHeader component.
 * 
 * Displays incident header with title, number, status, priority, and watchers button.
 */

import type { Incident } from '../types/incident.types';
import { IncidentStatusBadge } from './IncidentStatusBadge';
import { IncidentPriorityBadge } from './IncidentPriorityBadge';
import { IncidentWatcherButton } from './IncidentWatcherButton';

interface IncidentHeaderProps {
  incident: Incident;
  className?: string;
}

export function IncidentHeader({ incident, className = '' }: IncidentHeaderProps) {
  return (
    <div className={`space-y-4 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex-1 min-w-[240px]">
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <span className="text-sm font-mono text-muted-foreground">
              {incident.incident_number}
            </span>
            <IncidentStatusBadge status={incident.status} />
            <IncidentPriorityBadge priority={incident.priority} />
          </div>
          
          <h1 className="text-2xl font-bold text-foreground">
            {incident.title}
          </h1>
        </div>

        {/* Incident Watchers / Subscribers Subscription Control */}
        <div className="shrink-0 pt-1">
          <IncidentWatcherButton
            incidentId={incident.id}
            initialIsWatching={incident.is_watching}
            initialWatchersCount={incident.watchers_count}
          />
        </div>
      </div>
    </div>
  );
}
