/**
 * PlatformAdministratorsPage - Phase 01C.
 *
 * Superuser-only platform administrator directory and authority lifecycle management.
 * Strictly forbidden for non-superusers.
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
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <PlatformHeader />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Heading */}
        <div className="mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
                <Users className="w-6 h-6 text-indigo-400" />
                Platform Administrators
              </h1>
              <p className="text-sm text-slate-400 mt-1">
                Manage platform superuser privileges, staff authorizations, and account active states.
              </p>
            </div>
            <Button
              onClick={() => setIsAddModalOpen(true)}
              className="bg-indigo-600 hover:bg-indigo-700 text-white flex items-center gap-2 self-start sm:self-auto shadow-lg shadow-indigo-600/20"
            >
              <UserPlus className="w-4 h-4" />
              <span>Add Administrator</span>
            </Button>
          </div>
        </div>

        {/* Metrics Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <Card className="bg-slate-900 border-slate-800 shadow-sm">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                  Total Admins
                </p>
                <h3 className="text-2xl font-bold text-white mt-1">
                  {isMetricsLoading ? '...' : metrics?.total_admins ?? 0}
                </h3>
              </div>
              <div className="p-3 bg-indigo-500/10 rounded-xl border border-indigo-500/20 text-indigo-400">
                <Users className="w-6 h-6" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900 border-slate-800 shadow-sm">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                  Superusers
                </p>
                <h3 className="text-2xl font-bold text-purple-400 mt-1">
                  {isMetricsLoading ? '...' : metrics?.superusers ?? 0}
                </h3>
              </div>
              <div className="p-3 bg-purple-500/10 rounded-xl border border-purple-500/20 text-purple-400">
                <ShieldAlert className="w-6 h-6" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900 border-slate-800 shadow-sm">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                  Platform Staff
                </p>
                <h3 className="text-2xl font-bold text-blue-400 mt-1">
                  {isMetricsLoading ? '...' : metrics?.staff ?? 0}
                </h3>
              </div>
              <div className="p-3 bg-blue-500/10 rounded-xl border border-blue-500/20 text-blue-400">
                <Shield className="w-6 h-6" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900 border-slate-800 shadow-sm">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                  Active
                </p>
                <h3 className="text-2xl font-bold text-emerald-400 mt-1">
                  {isMetricsLoading ? '...' : metrics?.active ?? 0}
                </h3>
              </div>
              <div className="p-3 bg-emerald-500/10 rounded-xl border border-emerald-500/20 text-emerald-400">
                <UserCheck className="w-6 h-6" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters and Search Bar */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 mb-6 shadow-sm flex flex-col md:flex-row gap-4 justify-between items-center">
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search by email, name..."
              className="pl-9 bg-slate-950 border-slate-800 text-white placeholder-slate-500 text-sm focus:border-indigo-500"
            />
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-slate-400" />
              <select
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="bg-slate-950 border border-slate-800 text-slate-300 text-sm rounded-lg px-3 py-2 focus:border-indigo-500 focus:outline-none"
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
              className="bg-slate-950 border border-slate-800 text-slate-300 text-sm rounded-lg px-3 py-2 focus:border-indigo-500 focus:outline-none"
            >
              <option value="">All Statuses</option>
              <option value="true">Active Only</option>
              <option value="false">Inactive Only</option>
            </select>
          </div>
        </div>

        {/* Error State */}
        {error && (
          <div className="mb-6 p-4 rounded-xl bg-rose-950/40 border border-rose-800/80 text-rose-300 flex items-center justify-between">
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
              className="border-rose-800 text-rose-300 hover:bg-rose-950"
            >
              Retry
            </Button>
          </div>
        )}

        {/* Administrators Table */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm">
          {isAdminsLoading ? (
            <div className="py-20 flex justify-center items-center">
              <Loading size="lg" />
            </div>
          ) : !adminsData?.results || adminsData.results.length === 0 ? (
            <div className="text-center py-16 px-4">
              <ShieldCheck className="w-12 h-12 text-slate-600 mx-auto mb-3" />
              <h3 className="text-base font-medium text-slate-300">No administrators found</h3>
              <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">
                No platform administrators match your current filter parameters.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-300">
                <thead className="bg-slate-950/60 border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
                  <tr>
                    <th scope="col" className="px-6 py-3.5">
                      Administrator
                    </th>
                    <th scope="col" className="px-6 py-3.5">
                      Role
                    </th>
                    <th scope="col" className="px-6 py-3.5">
                      Status
                    </th>
                    <th scope="col" className="px-6 py-3.5">
                      Last Login
                    </th>
                    <th scope="col" className="px-6 py-3.5">
                      Created
                    </th>
                    <th scope="col" className="px-6 py-3.5 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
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
                        className="hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="px-6 py-4">
                          <div className="flex items-center space-x-3">
                            <div className="w-9 h-9 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-xs text-indigo-400">
                              {initials}
                            </div>
                            <div>
                              <div className="flex items-center space-x-2">
                                <span className="font-medium text-white">{displayName}</span>
                                {isSelf && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                                    You
                                  </span>
                                )}
                              </div>
                              <span className="text-xs text-slate-500 block">{admin.email}</span>
                            </div>
                          </div>
                        </td>

                        <td className="px-6 py-4">
                          {admin.is_superuser ? (
                            <Badge
                              variant="secondary"
                              className="bg-purple-900/40 text-purple-300 border border-purple-700/60 flex items-center gap-1.5 w-fit"
                            >
                              <ShieldAlert className="w-3.5 h-3.5 text-purple-400" />
                              Superuser
                            </Badge>
                          ) : admin.is_staff ? (
                            <Badge
                              variant="secondary"
                              className="bg-blue-900/40 text-blue-300 border border-blue-700/60 flex items-center gap-1.5 w-fit"
                            >
                              <Shield className="w-3.5 h-3.5 text-blue-400" />
                              Platform Staff
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="bg-slate-800 text-slate-400">
                              Standard User
                            </Badge>
                          )}
                        </td>

                        <td className="px-6 py-4">
                          {admin.is_active ? (
                            <Badge
                              variant="secondary"
                              className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center gap-1 w-fit"
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
                              Active
                            </Badge>
                          ) : (
                            <Badge
                              variant="secondary"
                              className="bg-rose-500/10 text-rose-400 border border-rose-500/30 flex items-center gap-1 w-fit"
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-400 inline-block" />
                              Inactive
                            </Badge>
                          )}
                        </td>

                        <td className="px-6 py-4 text-xs text-slate-400">
                          {formatDate(admin.last_login)}
                        </td>

                        <td className="px-6 py-4 text-xs text-slate-400">
                          {formatDate(admin.created_at)}
                        </td>

                        <td className="px-6 py-4 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleOpenUpdate(admin)}
                            className="border-slate-700 text-slate-300 hover:bg-slate-800 text-xs"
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
          )}

          {/* Pagination Controls */}
          {adminsData && adminsData.count > 15 && (
            <div className="px-6 py-4 bg-slate-950/60 border-t border-slate-800 flex items-center justify-between">
              <span className="text-xs text-slate-400">
                Showing {adminsData.results.length} of {adminsData.count} administrators
              </span>
              <div className="flex items-center space-x-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage <= 1 || isAdminsLoading}
                  className="border-slate-800 text-slate-400 hover:bg-slate-900"
                >
                  <ChevronLeft className="w-4 h-4 mr-1" />
                  Previous
                </Button>
                <span className="text-xs text-slate-400 px-2">
                  Page {currentPage} of {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage >= totalPages || isAdminsLoading}
                  className="border-slate-800 text-slate-400 hover:bg-slate-900"
                >
                  Next
                  <ChevronRight className="w-4 h-4 ml-1" />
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
