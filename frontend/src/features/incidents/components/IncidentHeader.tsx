/**
 * IncidentHeader component.
 * 
 * Displays incident header with title, number, status, priority, watchers button,
 * and operational quick actions (Clone, Merge).
 */

import { useState } from 'react';
import type { Incident } from '../types/incident.types';
import { IncidentStatusBadge } from './IncidentStatusBadge';
import { IncidentPriorityBadge } from './IncidentPriorityBadge';
import { IncidentWatcherButton } from './IncidentWatcherButton';
import { CloneIncidentModal } from './CloneIncidentModal';
import { MergeIncidentModal } from './MergeIncidentModal';
import { Button } from '../../../components/ui/Button';
import { Copy, GitMerge } from 'lucide-react';
import { useOrganizationContext } from '../../organizations/context/organizationContextDef';

interface IncidentHeaderProps {
  incident: Incident;
  className?: string;
}

export function IncidentHeader({ incident, className = '' }: IncidentHeaderProps) {
  const { hasPermission } = useOrganizationContext();
  const [isCloneOpen, setIsCloneOpen] = useState(false);
  const [isMergeOpen, setIsMergeOpen] = useState(false);

  const canClone = hasPermission('incident.create');
  const canMerge =
    (hasPermission('incident.merge') || hasPermission('incident.update')) &&
    !incident.merged_into_id &&
    incident.status !== 'CLOSED';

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
            {incident.merged_into_id && (
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-amber-500/10 text-amber-500 border border-amber-500/30">
                Merged
              </span>
            )}
          </div>
          
          <h1 className="text-2xl font-bold text-foreground">
            {incident.title}
          </h1>
        </div>

        {/* Header Action Controls */}
        <div className="flex items-center gap-2 flex-wrap shrink-0 pt-1">
          {canClone && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsCloneOpen(true)}
              className="gap-1.5 text-xs h-9"
              data-testid="clone-incident-button"
            >
              <Copy className="w-3.5 h-3.5 text-muted-foreground" />
              <span>Clone</span>
            </Button>
          )}

          {canMerge && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsMergeOpen(true)}
              className="gap-1.5 text-xs h-9"
              data-testid="merge-incident-button"
            >
              <GitMerge className="w-3.5 h-3.5 text-amber-500" />
              <span>Merge</span>
            </Button>
          )}

          {/* Incident Watchers / Subscribers Subscription Control */}
          <IncidentWatcherButton
            incidentId={incident.id}
            initialIsWatching={incident.is_watching}
            initialWatchersCount={incident.watchers_count}
          />
        </div>
      </div>

      {/* Clone Incident Modal */}
      {isCloneOpen && (
        <CloneIncidentModal
          incident={incident}
          isOpen={isCloneOpen}
          onClose={() => setIsCloneOpen(false)}
        />
      )}

      {/* Merge Incident Modal */}
      {isMergeOpen && (
        <MergeIncidentModal
          primaryIncident={incident}
          isOpen={isMergeOpen}
          onClose={() => setIsMergeOpen(false)}
        />
      )}
    </div>
  );
}
