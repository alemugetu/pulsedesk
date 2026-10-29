/**
 * IncidentBulkActionBar component.
 * 
 * Floating contextual action bar displayed when one or more incidents are selected.
 * Provides bulk status transitions, priority changes, and assignee assignments
 * with structured result reporting and lifecycle permission enforcement.
 */

import { useState } from 'react';
import {
  CheckSquare,
  X,
  AlertCircle,
  CheckCircle2,
  Users,
  Flag,
  ArrowRightCircle,
  Loader2,
} from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { useBulkIncidentActions } from '../hooks/useBulkIncidentActions';
import { useCurrentOrganization } from '../../organizations/context/organizationContextDef';
import { useOrganizationMembers } from '../../organizations/hooks/useOrganizationMembers';
import type { IncidentPriority, IncidentStatus } from '../types/incident.types';
import { cn } from '../../../utils/cn';

export interface IncidentBulkActionBarProps {
  selectedCount: number;
  selectedIds: string[];
  onClearSelection: () => void;
  className?: string;
}

export function IncidentBulkActionBar({
  selectedCount,
  selectedIds,
  onClearSelection,
  className = '',
}: IncidentBulkActionBarProps) {
  const organization = useCurrentOrganization();
  const orgId = organization?.id ?? '';
  const { data: members = [] } = useOrganizationMembers(orgId);
  const { performBulkActionAsync, isLoading } = useBulkIncidentActions();

  const [activeDropdown, setActiveDropdown] = useState<'status' | 'priority' | 'assignee' | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);

  if (selectedCount === 0) {
    return null;
  }

  const handleStatusChange = async (targetStatus: IncidentStatus) => {
    try {
      setActiveDropdown(null);
      const res = await performBulkActionAsync({
        incident_ids: selectedIds,
        action: 'set_status',
        status: targetStatus,
      });

      if (res.failed === 0) {
        setFeedback({
          type: 'success',
          message: `Successfully updated ${res.succeeded} incident${res.succeeded > 1 ? 's' : ''} to ${targetStatus}.`,
        });
        onClearSelection();
      } else if (res.succeeded > 0) {
        setFeedback({
          type: 'warning',
          message: `Updated ${res.succeeded} incident${res.succeeded > 1 ? 's' : ''}; ${res.failed} could not transition to ${targetStatus}.`,
        });
      } else {
        setFeedback({
          type: 'error',
          message: `Could not transition selected incident${selectedCount > 1 ? 's' : ''} to ${targetStatus} (invalid lifecycle state).`,
        });
      }
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Bulk status update failed.',
      });
    }
  };

  const handlePriorityChange = async (targetPriority: IncidentPriority) => {
    try {
      setActiveDropdown(null);
      const res = await performBulkActionAsync({
        incident_ids: selectedIds,
        action: 'set_priority',
        priority: targetPriority,
      });

      setFeedback({
        type: 'success',
        message: `Updated priority to ${targetPriority} for ${res.succeeded} incident${res.succeeded > 1 ? 's' : ''}.`,
      });
      onClearSelection();
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Bulk priority update failed.',
      });
    }
  };

  const handleAssigneeChange = async (assigneeId: string | null) => {
    try {
      setActiveDropdown(null);
      const res = await performBulkActionAsync({
        incident_ids: selectedIds,
        action: 'set_assignee',
        assignee_id: assigneeId,
      });

      setFeedback({
        type: 'success',
        message: `Updated assignee for ${res.succeeded} incident${res.succeeded > 1 ? 's' : ''}.`,
      });
      onClearSelection();
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Bulk assignee update failed.',
      });
    }
  };

  return (
    <div
      className={cn(
        'fixed bottom-6 left-1/2 -translate-x-1/2 z-40',
        'w-[95%] max-w-3xl rounded-2xl border border-border/80 shadow-2xl',
        'bg-card/95 backdrop-blur-md p-3 sm:p-4 text-foreground',
        'transition-all duration-200 animate-in fade-in slide-in-from-bottom-4',
        className
      )}
      role="region"
      aria-label="Bulk actions bar"
    >
      {feedback && (
        <div
          className={cn(
            'mb-3 px-3 py-2 rounded-lg text-xs sm:text-sm flex items-center justify-between gap-2 border',
            feedback.type === 'success' && 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400',
            feedback.type === 'warning' && 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400',
            feedback.type === 'error' && 'bg-destructive/10 border-destructive/30 text-destructive'
          )}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            {feedback.type === 'warning' && <AlertCircle className="w-4 h-4 shrink-0" />}
            {feedback.type === 'error' && <AlertCircle className="w-4 h-4 shrink-0" />}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Selection Count Badge */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary/10 text-primary font-medium text-sm">
            <CheckSquare className="w-4 h-4" />
            <span>
              {selectedCount} {selectedCount === 1 ? 'incident' : 'incidents'} selected
            </span>
          </div>

          <button
            type="button"
            onClick={onClearSelection}
            className="text-xs text-muted-foreground hover:text-foreground underline ml-1"
          >
            Clear selection
          </button>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap relative">
          {isLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground px-3 py-1.5">
              <Loader2 className="w-4 h-4 animate-spin text-primary" />
              <span>Applying updates...</span>
            </div>
          ) : (
            <>
              {/* Status Action Dropdown */}
              <div className="relative">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveDropdown(activeDropdown === 'status' ? null : 'status')}
                  className="gap-1.5"
                >
                  <ArrowRightCircle className="w-3.5 h-3.5" />
                  <span>Set Status</span>
                </Button>

                {activeDropdown === 'status' && (
                  <div className="absolute bottom-full mb-2 left-0 w-44 rounded-xl border border-border bg-popover shadow-xl p-1 z-50">
                    <button
                      type="button"
                      onClick={() => handleStatusChange('ACKNOWLEDGED')}
                      className="w-full text-left px-3 py-2 text-xs rounded-lg hover:bg-accent transition-colors"
                    >
                      Acknowledge
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStatusChange('IN_PROGRESS')}
                      className="w-full text-left px-3 py-2 text-xs rounded-lg hover:bg-accent transition-colors"
                    >
                      In Progress
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStatusChange('RESOLVED')}
                      className="w-full text-left px-3 py-2 text-xs rounded-lg hover:bg-accent transition-colors"
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStatusChange('CLOSED')}
                      className="w-full text-left px-3 py-2 text-xs rounded-lg hover:bg-accent transition-colors"
                    >
                      Close
                    </button>
                  </div>
                )}
              </div>

              {/* Priority Action Dropdown */}
              <div className="relative">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveDropdown(activeDropdown === 'priority' ? null : 'priority')}
                  className="gap-1.5"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>Set Priority</span>
                </Button>

                {activeDropdown === 'priority' && (
                  <div className="absolute bottom-full mb-2 left-0 w-40 rounded-xl border border-border bg-popover shadow-xl p-1 z-50">
                    <button
                      type="button"
                      onClick={() => handlePriorityChange('P1')}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-rose-500 rounded-lg hover:bg-accent transition-colors"
                    >
                      P1 — Critical
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePriorityChange('P2')}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-amber-500 rounded-lg hover:bg-accent transition-colors"
                    >
                      P2 — High
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePriorityChange('P3')}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-blue-500 rounded-lg hover:bg-accent transition-colors"
                    >
                      P3 — Medium
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePriorityChange('P4')}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-muted-foreground rounded-lg hover:bg-accent transition-colors"
                    >
                      P4 — Low
                    </button>
                  </div>
                )}
              </div>

              {/* Assignee Action Dropdown */}
              <div className="relative">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveDropdown(activeDropdown === 'assignee' ? null : 'assignee')}
                  className="gap-1.5"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Set Assignee</span>
                </Button>

                {activeDropdown === 'assignee' && (
                  <div className="absolute bottom-full mb-2 right-0 sm:left-0 w-56 max-h-56 overflow-y-auto rounded-xl border border-border bg-popover shadow-xl p-1 z-50">
                    <button
                      type="button"
                      onClick={() => handleAssigneeChange(null)}
                      className="w-full text-left px-3 py-2 text-xs rounded-lg hover:bg-accent text-muted-foreground transition-colors"
                    >
                      Unassigned
                    </button>
                    <div className="my-1 border-t border-border/50" />
                    {members.map((member) => (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => handleAssigneeChange(member.id)}
                        className="w-full text-left px-3 py-2 text-xs rounded-lg hover:bg-accent truncate transition-colors"
                        title={member.user?.email || member.id}
                      >
                        {member.user?.email}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          <button
            type="button"
            onClick={onClearSelection}
            className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors ml-1"
            title="Deselect all"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
