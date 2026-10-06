/**
 * PlatformAdministratorsPage - Phase 01C.
 *
 * Superuser-only platform administrator directory and authority lifecycle management.
 * Strictly forbidden for non-superusers.
 * Integrated with Light, Dark, and System theme system.
 */

import { useState } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Filter,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Loading } from '../../components/ui/Loading';
import { useAuth } from '../../features/auth/hooks/useAuth';
import { AddAdministratorModal } from '../../features/platform/components/AddAdministratorModal';
import { PlatformHeader } from '../../features/platform/components/PlatformHeader';
import { UpdateAdministratorModal } from '../../features/platform/components/UpdateAdministratorModal';
import {
  usePlatformAdminMetrics,
  usePlatformAdministrators,
} from '../../features/platform/hooks/usePlatformAdministrators';
import type { PlatformAdministrator } from '../../features/platform/types/platform';

export function PlatformAdministratorsPage() {
  const { authState } = useAuth();
  const currentUserId = authState.user?.id;

  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('');
  const [activeFilter, setActiveFilter] = useState<string>('');
  const [currentPage, setCurrentPage] = useState(1);

  // Modal states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedAdmin, setSelectedAdmin] = useState<PlatformAdministrator | null>(null);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);

  // Queries
  const { data: metrics, isLoading: isMetricsLoading } = usePlatformAdminMetrics();
  const {
    data: adminsData,
    isLoading: isAdminsLoading,
    error,
    refetch,
  } = usePlatformAdministrators({
    search: searchTerm,
    role: roleFilter || undefined,
    is_active: activeFilter === 'true' ? true : activeFilter === 'false' ? false : undefined,
    page: currentPage,
    page_size: 15,
  });

  const handleOpenUpdate = (admin: PlatformAdministrator) => {
    setSelectedAdmin(admin);
    setIsUpdateModalOpen(true);
  };

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return 'Never';
    try {
      return new Date(dateStr).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateStr;
    }
  };

  const totalPages = adminsData?.count ? Math.ceil(adminsData.count / 15) : 1;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <PlatformHeader />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Heading */}
        <div className="mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
                <Users className="w-6 h-6 text-primary" />
                Platform Administrators
              </h1>
              <p className="text-sm text-muted-foreground mt-1">
                Manage platform superuser privileges, staff authorizations, and account active states.
              </p>
            </div>
            <Button
              onClick={() => setIsAddModalOpen(true)}
              className="bg-primary hover:bg-primary-hover text-primary-foreground flex items-center gap-2 self-start sm:self-auto shadow-sm"
            >
              <UserPlus className="w-4 h-4" />
              <span>Add Administrator</span>
            </Button>
          </div>
        </div>

        {/* Metrics Cards Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6 sm:mb-8">
          <Card className="bg-card border-border shadow-xs">
            <CardContent className="p-3.5 sm:p-5 flex items-center justify-between">
              <div>
                <p className="text-[11px] sm:text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Total Admins
                </p>
                <h3 className="text-lg sm:text-2xl font-bold text-foreground mt-0.5 sm:mt-1">
                  {isMetricsLoading ? '...' : metrics?.total_admins ?? 0}
                </h3>
              </div>
              <div className="p-2 sm:p-3 bg-primary/10 rounded-xl border border-primary/20 text-primary shrink-0">
                <Users className="w-4 h-4 sm:w-6 sm:h-6" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border shadow-xs">
            <CardContent className="p-3.5 sm:p-5 flex items-center justify-between">
              <div>
                <p className="text-[11px] sm:text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Superusers
                </p>
                <h3 className="text-lg sm:text-2xl font-bold text-purple-600 dark:text-purple-400 mt-0.5 sm:mt-1">
                  {isMetricsLoading ? '...' : metrics?.superusers ?? 0}
                </h3>
              </div>
              <div className="p-2 sm:p-3 bg-purple-500/10 rounded-xl border border-purple-500/20 text-purple-600 dark:text-purple-400 shrink-0">
                <ShieldAlert className="w-4 h-4 sm:w-6 sm:h-6" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border shadow-xs">
            <CardContent className="p-3.5 sm:p-5 flex items-center justify-between">
              <div>
                <p className="text-[11px] sm:text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Platform Staff
                </p>
                <h3 className="text-lg sm:text-2xl font-bold text-blue-600 dark:text-blue-400 mt-0.5 sm:mt-1">
                  {isMetricsLoading ? '...' : metrics?.staff ?? 0}
                </h3>
              </div>
              <div className="p-2 sm:p-3 bg-blue-500/10 rounded-xl border border-blue-500/20 text-blue-600 dark:text-blue-400 shrink-0">
                <Shield className="w-4 h-4 sm:w-6 sm:h-6" />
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
                <UserCheck className="w-4 h-4 sm:w-6 sm:h-6" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters and Search Bar */}
        <div className="bg-card border border-border rounded-xl p-3 sm:p-4 mb-6 shadow-xs flex flex-col md:flex-row gap-3 sm:gap-4 justify-between items-stretch md:items-center">
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search by email, name..."
              className="pl-9 bg-background border-input text-foreground placeholder:text-muted-foreground focus:border-primary w-full text-xs"
            />
          </div>

          <div className="flex flex-col xs:flex-row items-stretch xs:items-center gap-2 sm:gap-3 w-full md:w-auto">
            <div className="flex items-center gap-2 flex-1 xs:flex-none">
              <Filter className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              <select
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="bg-background border border-input text-foreground text-xs rounded-lg px-2.5 sm:px-3 py-2 focus:border-primary focus:outline-hidden w-full xs:w-auto"
              >
                <option value="">All Roles</option>
                <option value="superuser">Superusers Only</option>
                <option value="staff">Platform Staff Only</option>
              </select>
            </div>

            <select
              value={activeFilter}
              onChange={(e) => {
                setActiveFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="bg-background border border-input text-foreground text-xs rounded-lg px-2.5 sm:px-3 py-2 focus:border-primary focus:outline-hidden flex-1 xs:flex-none"
            >
              <option value="">All Statuses</option>
              <option value="true">Active Only</option>
              <option value="false">Inactive Only</option>
            </select>
          </div>
        </div>

        {/* Error State */}
        {error && (
          <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800/80 dark:text-rose-300 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <p className="text-sm">
                Failed to load platform administrators. Superuser authorization required.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              className="border-rose-300 text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950"
            >
              Retry
            </Button>
          </div>
        )}

        {/* Administrators Container (Desktop Table + Mobile Cards) */}
        <div className="bg-card border border-border rounded-xl overflow-hidden shadow-xs">
          {isAdminsLoading ? (
            <div className="py-20 flex justify-center items-center">
              <Loading size="lg" />
            </div>
          ) : !adminsData?.results || adminsData.results.length === 0 ? (
            <div className="text-center py-16 px-4">
              <ShieldCheck className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
              <h3 className="text-base font-medium text-foreground">No administrators found</h3>
              <p className="text-sm text-muted-foreground mt-1 max-w-sm mx-auto">
                No platform administrators match your current filter parameters.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile View: Touch-Friendly Cards (< md) */}
              <div className="md:hidden divide-y divide-border">
                {adminsData.results.map((admin) => {
                  const isSelf = Boolean(currentUserId && admin.id === currentUserId);
                  const displayName =
                    admin.first_name || admin.last_name
                      ? `${admin.first_name} ${admin.last_name}`.trim()
                      : admin.email;
                  const initials =
                    admin.first_name && admin.last_name
                      ? `${admin.first_name[0]}${admin.last_name[0]}`.toUpperCase()
                      : admin.email.substring(0, 2).toUpperCase();

                  return (
                    <div key={admin.id} className="p-4 space-y-3 hover:bg-muted/20 transition-colors">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center space-x-3 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-muted border border-border flex items-center justify-center font-bold text-xs text-primary shrink-0">
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center space-x-1.5">
                              <span className="font-medium text-foreground truncate text-sm">{displayName}</span>
                              {isSelf && (
                                <span className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-primary/10 text-primary border border-primary/20 shrink-0">
                                  You
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-muted-foreground block truncate">{admin.email}</span>
                          </div>
                        </div>

                        <div className="shrink-0">
                          {admin.is_active ? (
                            <Badge variant="success">Active</Badge>
                          ) : (
                            <Badge variant="error">Inactive</Badge>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs py-2 px-3 rounded-lg bg-muted/30 border border-border">
                        <div className="flex items-center space-x-2">
                          <span className="text-muted-foreground text-[10px] uppercase font-semibold">Role:</span>
                          {admin.is_superuser ? (
                            <Badge
                              variant="secondary"
                              className="bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300 text-[10px] py-0"
                            >
                              Superuser
                            </Badge>
                          ) : admin.is_staff ? (
                            <Badge
                              variant="secondary"
                              className="bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300 text-[10px] py-0"
                            >
                              Platform Staff
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="text-[10px] py-0">Standard</Badge>
                          )}
                        </div>

                        <span className="text-muted-foreground text-[11px]">
                          Last login: {formatDate(admin.last_login)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs pt-0.5">
                        <span className="text-muted-foreground text-[11px]">
                          Joined {formatDate(admin.created_at)}
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenUpdate(admin)}
                          className="border-border text-foreground hover:bg-muted text-xs h-7 px-3"
                        >
                          Manage
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop View: Full Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm text-foreground">
                  <thead className="bg-muted/50 border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-6 py-3.5 font-semibold">
                        Administrator
                      </th>
                      <th scope="col" className="px-6 py-3.5 font-semibold">
                        Role
                      </th>
                      <th scope="col" className="px-6 py-3.5 font-semibold">
                        Status
                      </th>
                      <th scope="col" className="px-6 py-3.5 font-semibold">
                        Last Login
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
                    {adminsData.results.map((admin) => {
                      const isSelf = Boolean(currentUserId && admin.id === currentUserId);
                      const displayName =
                        admin.first_name || admin.last_name
                          ? `${admin.first_name} ${admin.last_name}`.trim()
                          : admin.email;
                      const initials =
                        admin.first_name && admin.last_name
                          ? `${admin.first_name[0]}${admin.last_name[0]}`.toUpperCase()
                          : admin.email.substring(0, 2).toUpperCase();

                      return (
                        <tr
                          key={admin.id}
                          className="hover:bg-muted/40 transition-colors"
                        >
                          <td className="px-6 py-4">
                            <div className="flex items-center space-x-3">
                              <div className="w-9 h-9 rounded-full bg-muted border border-border flex items-center justify-center font-bold text-xs text-primary">
                                {initials}
                              </div>
                              <div>
                                <div className="flex items-center space-x-2">
                                  <span className="font-medium text-foreground">{displayName}</span>
                                  {isSelf && (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary/10 text-primary border border-primary/20">
                                      You
                                    </span>
                                  )}
                                </div>
                                <span className="text-xs text-muted-foreground block">{admin.email}</span>
                              </div>
                            </div>
                          </td>

                          <td className="px-6 py-4">
                            {admin.is_superuser ? (
                              <Badge
                                variant="secondary"
                                className="bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300 border border-purple-300 dark:border-purple-700/60 flex items-center gap-1.5 w-fit"
                              >
                                <ShieldAlert className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                                Superuser
                              </Badge>
                            ) : admin.is_staff ? (
                              <Badge
                                variant="secondary"
                                className="bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300 border border-blue-300 dark:border-blue-700/60 flex items-center gap-1.5 w-fit"
                              >
                                <Shield className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                                Platform Staff
                              </Badge>
                            ) : (
                              <Badge variant="secondary">
                                Standard User
                              </Badge>
                            )}
                          </td>

                          <td className="px-6 py-4">
                            {admin.is_active ? (
                              <Badge variant="success">Active</Badge>
                            ) : (
                              <Badge variant="error">Inactive</Badge>
                            )}
                          </td>

                          <td className="px-6 py-4 text-xs text-muted-foreground">
                            {formatDate(admin.last_login)}
                          </td>

                          <td className="px-6 py-4 text-xs text-muted-foreground">
                            {formatDate(admin.created_at)}
                          </td>

                          <td className="px-6 py-4 text-right">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenUpdate(admin)}
                              className="border-border text-foreground hover:bg-muted text-xs"
                            >
                              Manage
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* Pagination Controls */}
          {adminsData && adminsData.count > 15 && (
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-muted/30 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3">
              <span className="text-xs text-muted-foreground text-center sm:text-left">
                Showing {adminsData.results.length} of {adminsData.count} administrators
              </span>
              <div className="flex items-center space-x-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage <= 1 || isAdminsLoading}
                  className="border-border text-foreground hover:bg-muted text-xs"
                >
                  <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                  Previous
                </Button>
                <span className="text-xs text-muted-foreground px-2">
                  Page {currentPage} of {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage >= totalPages || isAdminsLoading}
                  className="border-border text-foreground hover:bg-muted text-xs"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Add Administrator Modal */}
      <AddAdministratorModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSuccess={() => refetch()}
      />

      {/* Update Administrator Modal */}
      <UpdateAdministratorModal
        isOpen={isUpdateModalOpen}
        admin={selectedAdmin}
        currentUserId={currentUserId}
        onClose={() => {
          setIsUpdateModalOpen(false);
          setSelectedAdmin(null);
        }}
        onSuccess={() => refetch()}
      />
    </div>
  );
}
