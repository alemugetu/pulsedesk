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
import { Plus, Repeat, Download } from 'lucide-react';
import { useOrganizationContext } from '../../features/organizations/context/organizationContextDef';
import { useOrganizationMembers } from '../../features/organizations/hooks/useOrganizationMembers';
import { usePermissions, PermissionGate } from '../../features/permissions';
import { useAuth } from '../../features/auth/hooks/useAuth';
import type { Incident } from '../../features/incidents/types/incident.types';

export function IncidentsPage() {
  const navigate = useNavigate();
  const { currentOrganization: organization } = useOrganizationContext();
  const { hasPermission } = usePermissions();
  const { authState } = useAuth();
  const { filters, setFilter, setFiltersBulk, clearFilters, hasActiveFilters } = useIncidentFilters();
  const { data: members = [] } = useOrganizationMembers(organization?.id || '');
  
  const [selectedIncidentIds, setSelectedIncidentIds] = useState<string[]>([]);
  const [isSchedulesModalOpen, setIsSchedulesModalOpen] = useState(false);

  const { data, isLoading, error } = useIncidents(filters);
  const errorMessage = error ? (error instanceof Error ? error.message : String(error)) : null;

  const currentMember = members.find((m) => m.user.id === authState.user?.id);
  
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

  const handleExportCsv = () => {
    const incidents = data?.results || [];
    if (incidents.length === 0) return;

    const headers = [
      'Incident Number',
      'Title',
      'Priority',
      'Status',
      'Assignee',
      'Reporter',
      'Category',
      'Created At',
      'Updated At',
    ];

    const escapeCsv = (val: string | null | undefined) => {
      if (val === null || val === undefined) return '""';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    const rows = incidents.map((inc) => [
      escapeCsv(inc.incident_number),
      escapeCsv(inc.title),
      escapeCsv(inc.priority),
      escapeCsv(inc.status),
      escapeCsv(inc.assignee?.user?.email || 'Unassigned'),
      escapeCsv(inc.reporter?.email || ''),
      escapeCsv(inc.category?.name || 'Uncategorized'),
      escapeCsv(inc.created_at),
      escapeCsv(inc.updated_at),
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob(['\uFEFF', csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `incidents-${organization?.slug || 'export'}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (!organization) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-muted-foreground">Please select an organization to view incidents.</p>
      </div>
    );
  }

  const canManageSchedules =
    hasPermission('recurring_incident.manage') ||
    hasPermission('incident.create') ||
    hasPermission('incident.update');

  const isAssignedToMeActive = Boolean(currentMember && filters.assignee === currentMember.id);
  const isUnassignedActive = filters.assignee === 'unassigned';
  const isCriticalActive = filters.priority === 'P1';
  const isSlaBreachedActive = filters.sla_state === 'BREACHED';
  const isAllActive = !hasActiveFilters;

  return (
    <div className="space-y-6 pb-20">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Incidents</h1>
          <p className="text-muted-foreground">Manage and track operational incidents</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={handleExportCsv}
            className="gap-2"
            disabled={!data?.results || data.results.length === 0}
            data-testid="export-incidents-csv-button"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </Button>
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
          <PermissionGate permission="incident.create">
            <Button onClick={handleCreateIncident} className="gap-2">
              <Plus className="w-4 h-4" />
              <span>New Incident</span>
            </Button>
          </PermissionGate>
        </div>
      </div>

      <div className="space-y-4">
        {/* Quick Filter Presets */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
          <span className="text-muted-foreground font-medium mr-1 shrink-0">Views:</span>
          <button
            type="button"
            onClick={clearFilters}
            className={`px-3 py-1.5 rounded-lg border font-medium transition-colors shrink-0 ${
              isAllActive
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-card text-muted-foreground border-border hover:text-foreground'
            }`}
          >
            All Incidents
          </button>
          {currentMember && (
            <button
              type="button"
              onClick={() =>
                setFiltersBulk({
                  assignee: currentMember.id,
                  priority: undefined,
                  status: undefined,
                  category: undefined,
                  sla_state: undefined,
                  page: 1,
                })
              }
              className={`px-3 py-1.5 rounded-lg border font-medium transition-colors shrink-0 ${
                isAssignedToMeActive
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-card text-muted-foreground border-border hover:text-foreground'
              }`}
            >
              Assigned to Me
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              setFiltersBulk({
                assignee: 'unassigned',
                priority: undefined,
                status: undefined,
                category: undefined,
                sla_state: undefined,
                page: 1,
              })
            }
            className={`px-3 py-1.5 rounded-lg border font-medium transition-colors shrink-0 ${
              isUnassignedActive
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-card text-muted-foreground border-border hover:text-foreground'
            }`}
          >
            Unassigned
          </button>
          <button
            type="button"
            onClick={() =>
              setFiltersBulk({
                priority: 'P1',
                assignee: undefined,
                status: undefined,
                category: undefined,
                sla_state: undefined,
                page: 1,
              })
            }
            className={`px-3 py-1.5 rounded-lg border font-medium transition-colors shrink-0 ${
              isCriticalActive
                ? 'bg-destructive text-destructive-foreground border-destructive'
                : 'bg-card text-muted-foreground border-border hover:text-foreground'
            }`}
          >
            P1 Critical
          </button>
          <button
            type="button"
            onClick={() =>
              setFiltersBulk({
                sla_state: 'BREACHED',
                assignee: undefined,
                priority: undefined,
                status: undefined,
                category: undefined,
                page: 1,
              })
            }
            className={`px-3 py-1.5 rounded-lg border font-medium transition-colors shrink-0 ${
              isSlaBreachedActive
                ? 'bg-amber-600 text-white border-amber-600'
                : 'bg-card text-muted-foreground border-border hover:text-foreground'
            }`}
          >
            SLA Breached
          </button>
        </div>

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
