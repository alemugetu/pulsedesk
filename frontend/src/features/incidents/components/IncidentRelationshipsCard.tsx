import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Link2,
  Plus,
  Trash2,
  AlertTriangle,
  Ban,
  Copy,
  Zap,
  GitFork,
  ExternalLink,
} from 'lucide-react';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Loading } from '../../../components/ui/Loading';
import { useIncidentRelationships } from '../hooks/useIncidentRelationships';
import { useOrganizationContext } from '../../organizations/context/organizationContextDef';
import { IncidentStatusBadge } from './IncidentStatusBadge';
import { IncidentPriorityBadge } from './IncidentPriorityBadge';
import { LinkIncidentModal } from './LinkIncidentModal';
import type { Incident, RelationshipType } from '../types/incident.types';

interface IncidentRelationshipsCardProps {
  incident: Incident;
  className?: string;
}

export function IncidentRelationshipsCard({
  incident,
  className = '',
}: IncidentRelationshipsCardProps) {
  const { hasPermission } = useOrganizationContext();
  const canRelate =
    hasPermission('incident.relate') || hasPermission('incident.update');

  const {
    relationships,
    isLoading,
    isCreating,
    isDeleting,
    createRelationship,
    deleteRelationship,
  } = useIncidentRelationships(incident.id);

  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleLink = async (
    targetIncidentId: string,
    relationshipType: RelationshipType
  ) => {
    await createRelationship({
      target_incident_id: targetIncidentId,
      relationship_type: relationshipType,
    });
  };

  const handleDelete = async (relationshipId: string) => {
    setDeletingId(relationshipId);
    try {
      await deleteRelationship(relationshipId);
    } finally {
      setDeletingId(null);
    }
  };

  const getRelationshipBadge = (type: string) => {
    switch (type) {
      case 'BLOCKS':
        return {
          label: 'Blocks',
          icon: <AlertTriangle className="w-3 h-3" />,
          colorClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
        };
      case 'IS_BLOCKED_BY':
        return {
          label: 'Blocked by',
          icon: <Ban className="w-3 h-3" />,
          colorClass: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30',
        };
      case 'DUPLICATE_OF':
        return {
          label: 'Duplicate of',
          icon: <Copy className="w-3 h-3" />,
          colorClass: 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-400 border-zinc-500/30',
        };
      case 'CAUSED_BY':
        return {
          label: 'Caused by',
          icon: <GitFork className="w-3 h-3" />,
          colorClass: 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30',
        };
      case 'CAUSES':
        return {
          label: 'Causes',
          icon: <Zap className="w-3 h-3" />,
          colorClass: 'bg-amber-600/15 text-amber-700 dark:text-amber-400 border-amber-600/30',
        };
      case 'RELATES_TO':
      default:
        return {
          label: 'Relates to',
          icon: <Link2 className="w-3 h-3" />,
          colorClass: 'bg-primary/15 text-primary border-primary/30',
        };
    }
  };

  return (
    <Card className={`p-5 shadow-sm border-border bg-card ${className}`} data-testid="incident-relationships-card">
      <div className="flex items-center justify-between mb-3.5">
        <div className="flex items-center gap-2">
          <Link2 className="w-4 h-4 text-primary" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Linked Incidents ({relationships.length})
          </h2>
        </div>

        {canRelate && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsLinkModalOpen(true)}
            className="h-7 text-xs gap-1 px-2 text-primary hover:text-primary"
            data-testid="link-incident-button"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Link</span>
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="py-4 flex justify-center">
          <Loading size="sm" />
        </div>
      ) : relationships.length === 0 ? (
        <div className="text-center py-4 px-2 border border-dashed border-border/80 rounded-xl bg-muted/10">
          <p className="text-xs text-muted-foreground">
            No related, blocking, or duplicate incidents linked.
          </p>
          {canRelate && (
            <button
              type="button"
              onClick={() => setIsLinkModalOpen(true)}
              className="mt-2 text-xs font-medium text-primary hover:underline inline-flex items-center gap-1"
            >
              <Plus className="w-3 h-3" />
              <span>Link an incident</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {relationships.map((rel) => {
            const badge = getRelationshipBadge(rel.relationship_type);
            const isItemDeleting = deletingId === rel.id;

            return (
              <div
                key={rel.id}
                className="flex items-start justify-between gap-2 p-2.5 rounded-xl border border-border/70 bg-card hover:bg-accent/40 transition-colors group"
                data-testid={`relationship-item-${rel.id}`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${badge.colorClass}`}
                    >
                      {badge.icon}
                      {badge.label}
                    </span>
                    <RouterLink
                      to={`/app/incidents/${rel.related_incident.id}`}
                      className="text-xs font-mono font-bold text-foreground hover:text-primary transition-colors inline-flex items-center gap-1"
                    >
                      <span>{rel.related_incident.incident_number}</span>
                      <ExternalLink className="w-3 h-3 opacity-60 group-hover:opacity-100" />
                    </RouterLink>
                  </div>

                  <p className="text-xs font-medium text-foreground line-clamp-1">
                    {rel.related_incident.title}
                  </p>

                  <div className="flex items-center gap-2 pt-0.5">
                    <IncidentStatusBadge status={rel.related_incident.status} />
                    <IncidentPriorityBadge priority={rel.related_incident.priority} />
                  </div>
                </div>

                {canRelate && (
                  <button
                    type="button"
                    onClick={() => handleDelete(rel.id)}
                    disabled={isItemDeleting}
                    className="p-1 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors opacity-80 group-hover:opacity-100 shrink-0"
                    title="Unlink incident"
                    aria-label={`Unlink ${rel.related_incident.incident_number}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {isLinkModalOpen && (
        <LinkIncidentModal
          currentIncident={incident}
          isOpen={isLinkModalOpen}
          onClose={() => setIsLinkModalOpen(false)}
          onLink={handleLink}
          isLinking={isCreating}
        />
      )}
    </Card>
  );
}
