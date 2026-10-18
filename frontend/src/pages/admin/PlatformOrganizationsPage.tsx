/**
 * PlatformOrganizationsPage - Phase 01B.
 *
 * Cross-tenant organization directory and lifecycle management.
 * Available only to platform staff and superusers.
 * Integrated with Light, Dark, and System theme system.
 */

import { useState } from 'react';
import {
  AlertCircle,
  Archive,
  Building2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Filter,
  Layers,
  PauseCircle,
  PlayCircle,
  Search,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Loading } from '../../components/ui/Loading';
import { PlatformHeader } from '../../features/platform/components/PlatformHeader';
import { StatusTransitionModal } from '../../features/platform/components/StatusTransitionModal';
import {
  useArchiveOrganization,
  usePlatformOrganizationMetrics,
  usePlatformOrganizations,
  useReactivateOrganization,
  useSuspendOrganization,
  useUnarchiveOrganization,
} from '../../features/platform/hooks/usePlatformOrganizations';
import type { OrganizationStatus, PlatformOrganization } from '../../features/platform/types/platform';

export function PlatformOrganizationsPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [currentPage, setCurrentPage] = useState(1);

  // Modal state
  const [selectedOrg, setSelectedOrg] = useState<PlatformOrganization | null>(null);
  const [actionType, setActionType] = useState<'suspend' | 'reactivate' | 'archive' | 'unarchive'>('suspend');
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Queries
  const { data: metrics, isLoading: isMetricsLoading } = usePlatformOrganizationMetrics();
  const { data: orgsData, isLoading: isOrgsLoading, error } = usePlatformOrganizations({
    search: searchTerm,
    status: statusFilter,
    page: currentPage,
    page_size: 15,
  });

  // Mutations
  const suspendMutation = useSuspendOrganization();
  const reactivateMutation = useReactivateOrganization();
  const archiveMutation = useArchiveOrganization();
  const unarchiveMutation = useUnarchiveOrganization();

  const handleOpenAction = (org: PlatformOrganization, action: 'suspend' | 'reactivate' | 'archive' | 'unarchive') => {
    setSelectedOrg(org);
    setActionType(action);
    setIsModalOpen(true);
  };

  const handleConfirmAction = async (reason: string) => {
    if (!selectedOrg) return;
    if (actionType === 'suspend') {
      await suspendMutation.mutateAsync({ id: selectedOrg.id, reason });
    } else if (actionType === 'reactivate') {
      await reactivateMutation.mutateAsync({ id: selectedOrg.id, reason });
    } else if (actionType === 'archive') {
      await archiveMutation.mutateAsync({ id: selectedOrg.id, reason });
    } else if (actionType === 'unarchive') {
      await unarchiveMutation.mutateAsync({ id: selectedOrg.id, reason });
    }
  };

  const getStatusBadge = (status: OrganizationStatus) => {
    switch (status) {
      case 'ACTIVE':
        return <Badge variant="success">Active</Badge>;
      case 'SUSPENDED':
        return <Badge variant="warning">Suspended</Badge>;
      case 'ARCHIVED':
        return <Badge variant="error">Archived</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const totalPages = orgsData?.count ? Math.ceil(orgsData.count / 15) : 1;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <PlatformHeader />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Heading */}
        <div className="mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
                <Building2 className="w-6 h-6 text-primary" />
                Customer Organizations
              </h1>
              <p className="text-sm text-muted-foreground mt-1">
                Cross-tenant directory, health oversight, and lifecycle status control.
              </p>
            </div>
          </div>
        </div>

        {/* Metrics Summary Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6 sm:mb-8">
          <Card className="bg-card border-border shadow-xs">
            <CardContent className="p-3.5 sm:p-5 flex items-center justify-between">
              <div>
                <p className="text-[11px] sm:text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Total Tenants
                </p>
                <h3 className="text-lg sm:text-2xl font-bold text-foreground mt-0.5 sm:mt-1">
                  {isMetricsLoading ? '...' : metrics?.total ?? 0}
                </h3>
              </div>
              <div className="p-2 sm:p-3 bg-primary/10 rounded-xl border border-primary/20 text-primary shrink-0">
                <Layers className="w-4 h-4 sm:w-6 sm:h-6" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border shadow-xs">
            <CardContent className="p-3.5 sm:p-5 flex items-center justify-between">
              <div>
                <p className="text-[11px] sm:text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Active
                </p>
                <h3 className="text-lg sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 sm:mt-1">
                  {isMetricsLoading ? '...' : metrics?.active ?? 0}
                </h3>
              </div>
              <div className="p-2 sm:p-3 bg-emerald-500/10 rounded-xl border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 shrink-0">
                <PlayCircle className="w-4 h-4 sm:w-6 sm:h-6" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border shadow-xs">
            <CardContent className="p-3.5 sm:p-5 flex items-center justify-between">
              <div>
                <p className="text-[11px] sm:text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Suspended
                </p>
                <h3 className="text-lg sm:text-2xl font-bold text-amber-600 dark:text-amber-400 mt-0.5 sm:mt-1">
                  {isMetricsLoading ? '...' : metrics?.suspended ?? 0}
                </h3>
              </div>
              <div className="p-2 sm:p-3 bg-amber-500/10 rounded-xl border border-amber-500/20 text-amber-600 dark:text-amber-400 shrink-0">
                <PauseCircle className="w-4 h-4 sm:w-6 sm:h-6" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border shadow-xs">
            <CardContent className="p-3.5 sm:p-5 flex items-center justify-between">
              <div>
                <p className="text-[11px] sm:text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Archived
                </p>
                <h3 className="text-lg sm:text-2xl font-bold text-rose-600 dark:text-rose-400 mt-0.5 sm:mt-1">
                  {isMetricsLoading ? '...' : metrics?.archived ?? 0}
                </h3>
              </div>
              <div className="p-2 sm:p-3 bg-rose-500/10 rounded-xl border border-rose-500/20 text-rose-600 dark:text-rose-400 shrink-0">
                <Archive className="w-4 h-4 sm:w-6 sm:h-6" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filter and Search Bar */}
        <div className="bg-card border border-border rounded-xl p-3 sm:p-4 mb-6 shadow-xs flex flex-col md:flex-row gap-3 sm:gap-4 justify-between items-stretch md:items-center">
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search organizations or slug..."
              className="pl-9 bg-background border-input text-foreground placeholder:text-muted-foreground focus:border-primary w-full text-xs"
            />
          </div>

          <div className="flex items-center space-x-1.5 sm:space-x-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
            <Filter className="w-3.5 h-3.5 text-muted-foreground mr-0.5 shrink-0" />
            <button
              onClick={() => {
                setStatusFilter('');
                setCurrentPage(1);
              }}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors shrink-0 ${
                statusFilter === ''
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'bg-muted text-muted-foreground hover:text-foreground hover:bg-muted/80'
              }`}
            >
              All Statuses
            </button>
            <button
              onClick={() => {
                setStatusFilter('ACTIVE');
                setCurrentPage(1);
              }}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors shrink-0 ${
                statusFilter === 'ACTIVE'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-muted text-muted-foreground hover:text-foreground hover:bg-muted/80'
              }`}
            >
              Active
            </button>
            <button
              onClick={() => {
                setStatusFilter('SUSPENDED');
                setCurrentPage(1);
              }}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors shrink-0 ${
                statusFilter === 'SUSPENDED'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-muted text-muted-foreground hover:text-foreground hover:bg-muted/80'
              }`}
            >
              Suspended
            </button>
            <button
              onClick={() => {
                setStatusFilter('ARCHIVED');
                setCurrentPage(1);
              }}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors shrink-0 ${
                statusFilter === 'ARCHIVED'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-muted text-muted-foreground hover:text-foreground hover:bg-muted/80'
              }`}
            >
              Archived
            </button>
          </div>
        </div>

        {/* Organizations Container (Desktop Table + Mobile Cards) */}
        <div className="bg-card border border-border rounded-xl overflow-hidden shadow-xs">
          {isOrgsLoading ? (
            <div className="py-20 flex flex-col items-center justify-center">
              <Loading size="lg" />
              <p className="text-sm text-muted-foreground mt-4">Loading cross-tenant organizations...</p>
            </div>
          ) : error ? (
            <div className="p-8 text-center">
              <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
              <h3 className="text-base font-semibold text-foreground">Failed to load organizations</h3>
              <p className="text-sm text-muted-foreground mt-1 max-w-sm mx-auto">
                {error instanceof Error ? error.message : 'An error occurred fetching platform organizations.'}
              </p>
            </div>
          ) : !orgsData?.results || orgsData.results.length === 0 ? (
            <div className="py-16 text-center">
              <Building2 className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
              <h3 className="text-base font-semibold text-foreground">No organizations found</h3>
              <p className="text-sm text-muted-foreground mt-1">
                {searchTerm || statusFilter ? 'Try adjusting your search query or filters.' : 'No customer organizations registered yet.'}
              </p>
            </div>
          ) : (
            <>
              {/* Mobile View: Touch-Optimized Cards (< md) */}
              <div className="md:hidden divide-y divide-border">
                {orgsData.results.map((org) => (
                  <div key={org.id} className="p-4 space-y-3 hover:bg-muted/20 transition-colors">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/app/platform/organizations/${org.id}`}
                          className="font-semibold text-foreground hover:text-primary flex items-center space-x-1.5"
                        >
                          <span className="truncate">{org.name}</span>
                          <ExternalLink className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                        </Link>
                        <span className="text-xs text-muted-foreground font-mono block mt-0.5 truncate">
                          {org.slug}
                        </span>
                      </div>
                      <div className="shrink-0">{getStatusBadge(org.status)}</div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs py-2 px-3 rounded-lg bg-muted/30 border border-border">
                      <div className="min-w-0">
                        <span className="text-muted-foreground block text-[10px] uppercase font-semibold">Owner</span>
                        <span className="font-medium text-foreground truncate block">
                          {org.owner ? org.owner.full_name : 'Unassigned'}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[10px] uppercase font-semibold">Seats / Incidents</span>
                        <span className="font-medium text-foreground block">
                          {org.members_count} seats • {org.incidents_count} inc
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className="text-muted-foreground text-[11px]">
                        {new Date(org.created_at).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                      <div className="flex items-center space-x-2">
                        {org.status === 'ACTIVE' && (
                          <button
                            onClick={() => handleOpenAction(org, 'suspend')}
                            className="text-xs px-2.5 py-1 rounded bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 transition-colors"
                            title="Suspend Tenant"
                          >
                            Suspend
                          </button>
                        )}
                        {org.status === 'SUSPENDED' && (
                          <button
                            onClick={() => handleOpenAction(org, 'reactivate')}
                            className="text-xs px-2.5 py-1 rounded bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 transition-colors"
                            title="Reactivate Tenant"
                          >
                            Reactivate
                          </button>
                        )}
                        {org.status === 'ARCHIVED' && (
                          <button
                            onClick={() => handleOpenAction(org, 'unarchive')}
                            className="text-xs px-2.5 py-1 rounded bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 border border-sky-500/30 transition-colors"
                            title="Restore from Archive"
                          >
                            Unarchive
                          </button>
                        )}
                        <Link
                          to={`/app/platform/organizations/${org.id}`}
                          className="text-xs px-2.5 py-1 rounded bg-muted hover:bg-muted/80 text-foreground border border-border transition-colors font-medium"
                        >
                          Details
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop View: Full Data Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-muted/50 text-muted-foreground uppercase text-xs border-b border-border">
                    <tr>
                      <th scope="col" className="px-6 py-3.5 font-semibold">
                        Organization
                      </th>
                      <th scope="col" className="px-6 py-3.5 font-semibold">
                        Status
                      </th>
                      <th scope="col" className="px-6 py-3.5 font-semibold">
                        Owner
                      </th>
                      <th scope="col" className="px-6 py-3.5 font-semibold text-center">
                        Members
                      </th>
                      <th scope="col" className="px-6 py-3.5 font-semibold text-center">
                        Incidents
                      </th>
                      <th scope="col" className="px-6 py-3.5 font-semibold">
                        Created
                      </th>
                      <th scope="col" className="px-6 py-3.5 font-semibold text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {orgsData.results.map((org) => (
                      <tr
                        key={org.id}
                        className="hover:bg-muted/40 transition-colors group"
                      >
                        <td className="px-6 py-4">
                          <Link
                            to={`/app/platform/organizations/${org.id}`}
                            className="font-medium text-foreground group-hover:text-primary flex items-center space-x-2"
                          >
                            <span>{org.name}</span>
                            <ExternalLink className="w-3.5 h-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                          </Link>
                          <div className="text-xs text-muted-foreground font-mono mt-0.5">
                            {org.slug}
                          </div>
                        </td>

                        <td className="px-6 py-4 whitespace-nowrap">
                          {getStatusBadge(org.status)}
                        </td>

                        <td className="px-6 py-4">
                          {org.owner ? (
                            <div>
                              <div className="text-foreground font-medium text-xs">
                                {org.owner.full_name}
                              </div>
                              <div className="text-muted-foreground text-xs truncate max-w-[180px]">
                                {org.owner.email}
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">Unassigned</span>
                          )}
                        </td>

                        <td className="px-6 py-4 text-center">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-muted text-muted-foreground border border-border">
                            {org.members_count}
                          </span>
                        </td>

                        <td className="px-6 py-4 text-center">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-muted text-muted-foreground border border-border">
                            {org.incidents_count}
                          </span>
                        </td>

                        <td className="px-6 py-4 whitespace-nowrap text-xs text-muted-foreground">
                          {new Date(org.created_at).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </td>

                        <td className="px-6 py-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end space-x-2">
                            {org.status === 'ACTIVE' && (
                              <button
                                onClick={() => handleOpenAction(org, 'suspend')}
                                className="text-xs px-2.5 py-1 rounded bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 transition-colors"
                                title="Suspend Tenant"
                              >
                                Suspend
                              </button>
                            )}

                            {org.status === 'SUSPENDED' && (
                              <button
                                onClick={() => handleOpenAction(org, 'reactivate')}
                                className="text-xs px-2.5 py-1 rounded bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 transition-colors"
                                title="Reactivate Tenant"
                              >
                                Reactivate
                              </button>
                            )}

                            {org.status === 'ARCHIVED' && (
                              <button
                                onClick={() => handleOpenAction(org, 'unarchive')}
                                className="text-xs px-2.5 py-1 rounded bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 border border-sky-500/30 transition-colors"
                                title="Restore from Archive"
                              >
                                Unarchive
                              </button>
                            )}

                            <Link
                              to={`/app/platform/organizations/${org.id}`}
                              className="text-xs px-2.5 py-1 rounded bg-muted hover:bg-muted/80 text-foreground border border-border transition-colors font-medium"
                            >
                              Details
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* Pagination Footer */}
          {orgsData && orgsData.count > 15 && (
            <div className="p-3.5 sm:p-4 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground bg-muted/30">
              <div className="text-center sm:text-left">
                Showing{' '}
                <span className="font-medium text-foreground">
                  {(currentPage - 1) * 15 + 1}
                </span>{' '}
                to{' '}
                <span className="font-medium text-foreground">
                  {Math.min(currentPage * 15, orgsData.count)}
                </span>{' '}
                of <span className="font-medium text-foreground">{orgsData.count}</span> organizations
              </div>
              <div className="flex items-center space-x-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                  disabled={currentPage <= 1}
                  className="border-border text-foreground hover:bg-muted disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                  Prev
                </Button>
                <span className="px-2">
                  Page {currentPage} of {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                  disabled={currentPage >= totalPages}
                  className="border-border text-foreground hover:bg-muted disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Status Transition Action Modal */}
      {selectedOrg && (
        <StatusTransitionModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onConfirm={handleConfirmAction}
          organizationName={selectedOrg.name}
          actionType={actionType}
          isLoading={
            suspendMutation.isPending ||
            reactivateMutation.isPending ||
            archiveMutation.isPending ||
            unarchiveMutation.isPending
          }
        />
      )}
    </div>
  );
}
