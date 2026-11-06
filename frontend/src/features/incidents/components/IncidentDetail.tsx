/**
 * IncidentDetail component.
 * 
 * Enterprise operational layout for an incident:
 * - Desktop: 2-column layout (Operational Sidebar + Main Workspace)
 * - Mobile/Tablet: Fluid responsive stacked layout
 * - Status Actions with lifecycle permissions
 * - Interactive Assignee card with Reassign modal
 * - Visual Lifecycle Progression Stepper
 * - Integrated SLA Targets and Escalation Monitoring
 * - Collaboration Hub (Comments & Attachments)
 * - Incident Relationships Card
 */

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Activity, GitMerge } from 'lucide-react';
import type { Incident } from '../types/incident.types';
import { IncidentHeader } from './IncidentHeader';
import { IncidentStatusStepper } from './IncidentStatusStepper';
import { IncidentMetadata } from './IncidentMetadata';
import { IncidentStatusActions } from './IncidentStatusActions';
import { IncidentAssignee } from './IncidentAssignee';
import { IncidentTimeline } from './IncidentTimeline';
import { IncidentRelationshipsCard } from './IncidentRelationshipsCard';
import { Loading } from '../../../components/ui/Loading';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Card } from '../../../components/ui/Card';
import { CollaborationSection } from '../../collaboration/components/CollaborationSection';
import { SlaEscalationSection } from '../../sla/components/SlaEscalationSection';

interface IncidentDetailProps {
  incident: Incident | null;
  isLoading: boolean;
  error: string | null;
  onStatusChange?: (newStatus: string) => void;
  className?: string;
}

export function IncidentDetail({
  incident,
  isLoading,
  error,
  onStatusChange,
  className = '',
}: IncidentDetailProps) {
  const [activeTab, setActiveTab] = useState<'collaboration' | 'timeline'>('collaboration');

  if (isLoading) {
    return (
      <div className={`flex flex-col items-center justify-center py-20 ${className}`}>
        <Loading size="lg" />
        <p className="text-sm text-muted-foreground mt-3">Loading incident details...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`py-12 ${className}`}>
        <ErrorState
          title="Failed to load incident"
          description={error}
        />
      </div>
    );
  }

  if (!incident) {
    return null;
  }

  const isClosed = incident.status === 'CLOSED';

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Merged Incident Warning Banner */}
      {incident.merged_into_id && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-500 text-sm">
          <GitMerge className="w-5 h-5 shrink-0" />
          <div>
            <span className="font-semibold">Merged Incident:</span> This incident has been merged into{' '}
            <Link
              to={`/app/incidents/${incident.merged_into_id}`}
              className="font-semibold underline hover:text-amber-600 transition-colors"
              title={incident.merged_into_id}
            >
              Incident Ref #{incident.merged_into_id.slice(0, 8).toUpperCase()}
            </Link>{' '}
            and closed.
          </div>
        </div>
      )}

      {/* Top Header Card */}
      <Card className="p-6 shadow-sm border-border bg-card">
        <IncidentHeader incident={incident} />
        
        {/* Lifecycle Stepper */}
        <div className="mt-6 pt-5 border-t border-border/60">
          <IncidentStatusStepper
            currentStatus={incident.status}
            createdAt={incident.created_at}
            resolvedAt={incident.resolved_at}
          />
        </div>
      </Card>

      {/* Main Grid: 2 Columns on Desktop, Stacked on Mobile/Tablet */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left Column (2 Cols): Description & Collaboration */}
        <div className="lg:col-span-2 space-y-6">
          {/* Description Card */}
          <Card className="p-6 shadow-sm border-border bg-card">
            <h2 className="text-base font-semibold text-foreground mb-3">Incident Summary & Description</h2>
            <div className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed bg-muted/20 p-4 rounded-xl border border-border/50">
              {incident.description || 'No detailed incident description provided.'}
            </div>
          </Card>

          {/* Workspace Tabs: Discussion & Notes vs Activity Feed Timeline */}
          <div className="space-y-4">
            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-muted/50 border border-border w-fit text-xs font-medium">
              <button
                type="button"
                onClick={() => setActiveTab('collaboration')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg transition-all ${
                  activeTab === 'collaboration'
                    ? 'bg-card text-foreground shadow-xs font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
                data-testid="tab-collaboration"
              >
                <MessageSquare className="w-3.5 h-3.5 text-primary" />
                <span>Discussion & Attachments</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('timeline')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg transition-all ${
                  activeTab === 'timeline'
                    ? 'bg-card text-foreground shadow-xs font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
                data-testid="tab-timeline"
              >
                <Activity className="w-3.5 h-3.5 text-primary" />
                <span>Unified Activity Timeline</span>
              </button>
            </div>

            {activeTab === 'collaboration' ? (
              <div className="space-y-2">
                <CollaborationSection incidentId={incident.id} />
              </div>
            ) : (
              <IncidentTimeline incidentId={incident.id} />
            )}
          </div>
        </div>

        {/* Right Column (1 Col): Operational Sidebar */}
        <div className="space-y-6">
          {/* Status Actions Card */}
          <Card className="p-5 shadow-sm border-border bg-card">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3.5">
              Status Actions
            </h2>
            <IncidentStatusActions
              incident={incident}
              onStatusChange={onStatusChange}
            />
          </Card>

          {/* Assignee Card */}
          <Card className="p-5 shadow-sm border-border bg-card">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3.5">
              Incident Assignment
            </h2>
            <IncidentAssignee
              assignee={incident.assignee}
              incidentId={incident.id}
              isClosed={isClosed}
            />
          </Card>

          {/* Incident Relationships Card */}
          <IncidentRelationshipsCard incident={incident} />

          {/* SLA & Escalation Section */}
          <SlaEscalationSection incident={incident} />

          {/* Metadata Card */}
          <Card className="p-5 shadow-sm border-border bg-card">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3.5">
              Incident Details
            </h2>
            <IncidentMetadata incident={incident} />
          </Card>
        </div>
      </div>
    </div>
  );
}
