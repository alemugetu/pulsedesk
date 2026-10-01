/**
 * PlatformOrganizationDetailPage - Phase 01B.
 *
 * Detailed organization view and lifecycle controls for platform staff.
 */

import { useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Clock,
  Flame,
  History,
  Mail,
  PauseCircle,
  PlayCircle,
  Archive,
  User,
  Users,

} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { Loading } from '../../components/ui/Loading';
import { PlatformHeader } from '../../features/platform/components/PlatformHeader';
import { StatusTransitionModal } from '../../features/platform/components/StatusTransitionModal';
import {
  useArchiveOrganization,
  usePlatformOrganizationDetail,
  useReactivateOrganization,
  useSuspendOrganization,
} from '../../features/platform/hooks/usePlatformOrganizations';
import type { OrganizationStatus } from '../../features/platform/types/platform';

export function PlatformOrganizationDetailPage() {
  const { organizationId } = useParams<{ organizationId: string }>();

  const { data: org, isLoading, error } = usePlatformOrganizationDetail(
    organizationId || ''
  );

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [actionType, setActionType] = useState<'suspend' | 'reactivate' | 'archive'>('suspend');

  const suspendMutation = useSuspendOrganization();
  const reactivateMutation = useReactivateOrganization();
  const archiveMutation = useArchiveOrganization();

  const handleOpenAction = (action: 'suspend' | 'reactivate' | 'archive') => {
    setActionType(action);
    setIsModalOpen(true);
  };

  const handleConfirmAction = async (reason: string) => {
    if (!org) return;
    if (actionType === 'suspend') {
      await suspendMutation.mutateAsync({ id: org.id, reason });
    } else if (actionType === 'reactivate') {
      await reactivateMutation.mutateAsync({ id: org.id, reason });
    } else if (actionType === 'archive') {
      await archiveMutation.mutateAsync({ id: org.id, reason });
    }
  };

  const getStatusBadge = (status?: OrganizationStatus) => {
    switch (status) {
      case 'ACTIVE':
        return (
          <Badge variant="secondary" className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
            Active
          </Badge>
        );
      case 'SUSPENDED':
        return (
          <Badge variant="secondary" className="bg-amber-500/10 text-amber-400 border border-amber-500/30">
            Suspended
          </Badge>
        );
      case 'ARCHIVED':
        return (
          <Badge variant="secondary" className="bg-rose-500/10 text-rose-400 border border-rose-500/30">
            Archived
          </Badge>
        );
      default:
        return <Badge variant="secondary">{status || 'Unknown'}</Badge>;
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
        <PlatformHeader />
        <div className="flex-1 flex items-center justify-center">
          <Loading size="lg" />
        </div>
      </div>
    );
  }

  if (error || !org) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
        <PlatformHeader />
        <main className="max-w-4xl mx-auto px-4 py-16 text-center">
          <Building2 className="w-12 h-12 text-slate-600 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-white">Organization not found</h2>
          <p className="text-sm text-slate-400 mt-2">
            The requested organization does not exist or you do not have permission to view it.
          </p>
          <Link
            to="/app/platform"
            className="inline-flex items-center space-x-2 mt-6 text-sm text-indigo-400 hover:text-indigo-300"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Organization Directory</span>
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <PlatformHeader />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Navigation Breadcrumb */}
        <div className="mb-6">
          <Link
            to="/app/platform"
            className="text-xs text-slate-400 hover:text-slate-200 inline-flex items-center space-x-1.5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Organizations Directory</span>
          </Link>
        </div>

        {/* Header with Title and Lifecycle Controls */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 mb-8 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center space-x-4">
              <div className="w-14 h-14 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-indigo-400 shadow-inner">
                <Building2 className="w-7 h-7" />
              </div>
              <div>
                <div className="flex items-center space-x-3">
                  <h1 className="text-2xl font-bold text-white">{org.name}</h1>
                  {getStatusBadge(org.status)}
                </div>
                <div className="flex items-center space-x-3 text-xs text-slate-400 mt-1 font-mono">
                  <span>slug: {org.slug}</span>
                  <span>•</span>
                  <span>id: {org.id}</span>
                </div>
              </div>
            </div>

            {/* Lifecycle Action Buttons */}
            <div className="flex items-center space-x-2.5">
              {org.status === 'ACTIVE' && (
                <Button
                  onClick={() => handleOpenAction('suspend')}
                  className="bg-amber-600 hover:bg-amber-700 text-white text-xs px-3.5 py-1.5 flex items-center space-x-1.5"
                >
                  <PauseCircle className="w-4 h-4" />
                  <span>Suspend Tenant</span>
                </Button>
              )}

              {org.status === 'SUSPENDED' && (
                <Button
                  onClick={() => handleOpenAction('reactivate')}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs px-3.5 py-1.5 flex items-center space-x-1.5"
                >
                  <PlayCircle className="w-4 h-4" />
                  <span>Reactivate Tenant</span>
                </Button>
              )}

              {org.status !== 'ARCHIVED' && (
                <Button
                  variant="outline"
                  onClick={() => handleOpenAction('archive')}
                  className="border-slate-800 text-slate-400 hover:text-rose-400 hover:border-rose-900/50 text-xs px-3.5 py-1.5 flex items-center space-x-1.5"
                >
                  <Archive className="w-4 h-4" />
                  <span>Archive</span>
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Main Details Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
          {/* Column 1: Organization Overview */}
          <Card className="bg-slate-900 border-slate-800 shadow-sm">
            <CardHeader className="pb-3 border-b border-slate-800">
              <CardTitle className="text-sm font-semibold text-slate-200 flex items-center space-x-2">
                <Building2 className="w-4 h-4 text-indigo-400" />
                <span>Tenant Overview</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-4 text-xs">
              <div>
                <span className="text-slate-500 block mb-0.5">Organization Name</span>
                <span className="text-slate-200 font-medium text-sm">{org.name}</span>
              </div>
              <div>
                <span className="text-slate-500 block mb-0.5">Slug</span>
                <span className="text-slate-300 font-mono">{org.slug}</span>
              </div>
              <div>
                <span className="text-slate-500 block mb-0.5">Registration Date</span>
                <span className="text-slate-300 flex items-center space-x-1.5 mt-0.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                  <span>
                    {new Date(org.created_at).toLocaleDateString(undefined, {
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </span>
                </span>
              </div>
              <div>
                <span className="text-slate-500 block mb-0.5">Last Updated</span>
                <span className="text-slate-300 flex items-center space-x-1.5 mt-0.5">
                  <Clock className="w-3.5 h-3.5 text-slate-500" />
                  <span>{new Date(org.updated_at).toLocaleString()}</span>
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Column 2: Owner Contact */}
          <Card className="bg-slate-900 border-slate-800 shadow-sm">
            <CardHeader className="pb-3 border-b border-slate-800">
              <CardTitle className="text-sm font-semibold text-slate-200 flex items-center space-x-2">
                <User className="w-4 h-4 text-violet-400" />
                <span>Owner & Primary Contact</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-4 text-xs">
              {org.owner ? (
                <>
                  <div>
                    <span className="text-slate-500 block mb-0.5">Full Name</span>
                    <span className="text-slate-200 font-medium text-sm">
                      {org.owner.full_name}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block mb-0.5">Email Address</span>
                    <span className="text-slate-300 flex items-center space-x-1.5 mt-0.5">
                      <Mail className="w-3.5 h-3.5 text-slate-500" />
                      <a
                        href={`mailto:${org.owner.email}`}
                        className="text-indigo-400 hover:underline"
                      >
                        {org.owner.email}
                      </a>
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block mb-0.5">Owner User ID</span>
                    <span className="text-slate-400 font-mono text-[11px]">
                      {org.owner.id}
                    </span>
                  </div>
                </>
              ) : (
                <div className="py-6 text-center text-slate-500">
                  No owner account attached.
                </div>
              )}
            </CardContent>
          </Card>

          {/* Column 3: Operational Activity */}
          <Card className="bg-slate-900 border-slate-800 shadow-sm">
            <CardHeader className="pb-3 border-b border-slate-800">
              <CardTitle className="text-sm font-semibold text-slate-200 flex items-center space-x-2">
                <Flame className="w-4 h-4 text-amber-400" />
                <span>Operational Activity</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5 grid grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-center">
                <Users className="w-5 h-5 text-indigo-400 mx-auto mb-1.5" />
                <div className="text-2xl font-bold text-white">{org.members_count}</div>
                <div className="text-[11px] text-slate-500 uppercase mt-0.5 tracking-wider">
                  Active Members
                </div>
              </div>
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-center">
                <Flame className="w-5 h-5 text-amber-400 mx-auto mb-1.5" />
                <div className="text-2xl font-bold text-white">{org.incidents_count}</div>
                <div className="text-[11px] text-slate-500 uppercase mt-0.5 tracking-wider">
                  Total Incidents
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Recent Audit Activity Timeline */}
        <Card className="bg-slate-900 border-slate-800 shadow-sm">
          <CardHeader className="pb-3 border-b border-slate-800">
            <CardTitle className="text-sm font-semibold text-slate-200 flex items-center space-x-2">
              <History className="w-4 h-4 text-indigo-400" />
              <span>Administrative & Security Audit History</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            {!org.recent_audit_logs || org.recent_audit_logs.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">
                No recent administrative events recorded for this organization.
              </p>
            ) : (
              <div className="space-y-4">
                {org.recent_audit_logs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3.5 rounded-lg bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-semibold text-slate-200 font-mono">
                          {log.action}
                        </span>
                        <span className="text-slate-500">by {log.actor_email}</span>
                      </div>
                      {log.changes && Object.keys(log.changes).length > 0 && (
                        <div className="mt-1 text-slate-400 font-mono text-[11px]">
                          {typeof log.changes.reason === 'string'
                            ? `Reason: ${log.changes.reason}`
                            : JSON.stringify(log.changes)}
                        </div>
                      )}
                    </div>
                    <div className="text-slate-500 whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </main>

      {/* Lifecycle Transition Modal */}
      <StatusTransitionModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onConfirm={handleConfirmAction}
        organizationName={org.name}
        actionType={actionType}
        isLoading={
          suspendMutation.isPending ||
          reactivateMutation.isPending ||
          archiveMutation.isPending
        }
      />
    </div>
  );
}
