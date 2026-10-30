/**
 * IncidentsPage component.
 * 
 * Main page for incident management.
 * Displays incident list with search, filters, pagination, bulk operations, and recurring schedules.
 */

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useIncidents } from '../../features/incidents/hooks/useIncidents';
import { useIncidentFilters } from '../../features/incidents/hooks/useIncidentFilters';
import { IncidentList } from '../../features/incidents/components/IncidentList';
import { IncidentSearch } from '../../features/incidents/components/IncidentSearch';
import { IncidentFilters } from '../../features/incidents/components/IncidentFilters';
import { IncidentPagination } from '../../features/incidents/components/IncidentPagination';
import { IncidentBulkActionBar } from '../../features/incidents/components/IncidentBulkActionBar';
import { RecurringSchedulesModal } from '../../features/incidents/components/RecurringSchedulesModal';
import { Button } from '../../components/ui/Button';
import { Plus, Repeat } from 'lucide-react';
import { useOrganizationContext } from '../../features/organizations/context/organizationContextDef';
import type { Incident } from '../../features/incidents/types/incident.types';

export function IncidentsPage() {
  const navigate = useNavigate();
  const { currentOrganization: organization, hasPermission } = useOrganizationContext();
  const { filters, setFilter, clearFilters, hasActiveFilters } = useIncidentFilters();
  
  const [selectedIncidentIds, setSelectedIncidentIds] = useState<string[]>([]);
  const [isSchedulesModalOpen, setIsSchedulesModalOpen] = useState(false);

  const { data, isLoading, error } = useIncidents(filters);
  const errorMessage = error ? (error instanceof Error ? error.message : String(error)) : null;
  
  const handleIncidentClick = (incident: Incident) => {
    navigate(`/app/incidents/${incident.id}`);
  };

  const handleCreateIncident = () => {
    navigate('/app/incidents/new');
  };

  const handlePageChange = (page: number) => {
    setFilter('page', page);
    setSelectedIncidentIds([]);
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIncidentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAll = (selectAll: boolean) => {
    const pageIncidents = data?.results ?? [];
    if (selectAll) {
      const allIds = pageIncidents.map((inc) => inc.id);
      setSelectedIncidentIds(allIds);
    } else {
      setSelectedIncidentIds([]);
    }
  };

  if (!organization) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-muted-foreground">Please select an organization to view incidents.</p>
      </div>
    );
  }

  const canCreateIncident = hasPermission('incident.create');
  const canManageSchedules =
    hasPermission('recurring_incident.manage') ||
    hasPermission('incident.create') ||
    hasPermission('incident.update');

  return (
    <div className="space-y-6 pb-20">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Incidents</h1>
          <p className="text-muted-foreground">Manage and track operational incidents</p>
        </div>
        <div className="flex items-center gap-2">
          {canManageSchedules && (
            <Button
              variant="outline"
              onClick={() => setIsSchedulesModalOpen(true)}
              className="gap-2"
              data-testid="recurring-schedules-button"
            >
              <Repeat className="w-4 h-4" />
              <span>Recurring Schedules</span>
            </Button>
          )}
          {canCreateIncident && (
            <Button onClick={handleCreateIncident} className="gap-2">
              <Plus className="w-4 h-4" />
              <span>New Incident</span>
            </Button>
          )}
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="flex-1">
            <IncidentSearch
              value={filters.search || ''}
              onChange={(value) => setFilter('search', value)}
            />
          </div>
        </div>

        <IncidentFilters
          status={filters.status}
          priority={filters.priority}
          assignee={filters.assignee}
          category={filters.category}
          onStatusChange={(value) => setFilter('status', value)}
          onPriorityChange={(value) => setFilter('priority', value)}
          onAssigneeChange={(value) => setFilter('assignee', value)}
          onCategoryChange={(value) => setFilter('category', value)}
          onClearFilters={clearFilters}
          hasActiveFilters={hasActiveFilters}
        />
      </div>

      <IncidentList
        incidents={data?.results || []}
        isLoading={isLoading}
        error={errorMessage || null}
        onIncidentClick={handleIncidentClick}
        selectedIds={selectedIncidentIds}
        onToggleSelect={handleToggleSelect}
        onSelectAll={handleSelectAll}
      />

      {data?.meta && (
        <IncidentPagination
          meta={data.meta}
          onPageChange={handlePageChange}
          isLoading={isLoading}
        />
      )}

      {/* Floating Bulk Action Bar */}
      <IncidentBulkActionBar
        selectedCount={selectedIncidentIds.length}
        selectedIds={selectedIncidentIds}
        onClearSelection={() => setSelectedIncidentIds([])}
      />

      {/* Recurring Schedules Modal */}
      <RecurringSchedulesModal
        isOpen={isSchedulesModalOpen}
        onClose={() => setIsSchedulesModalOpen(false)}
      />
    </div>
  );
}
