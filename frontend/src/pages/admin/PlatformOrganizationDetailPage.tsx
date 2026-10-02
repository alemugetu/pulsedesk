/**
 * PlatformOrganizationDetailPage - Phase 01B.
 *
 * Detailed organization view and lifecycle controls for platform staff.
 * Integrated with Light, Dark, and System theme system.
 */

import { useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Building2,
  Calendar,
  Clock,
  Flame,
  History,
  Mail,
  PauseCircle,
  PlayCircle,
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
        return <Badge variant="success">Active</Badge>;
      case 'SUSPENDED':
        return <Badge variant="warning">Suspended</Badge>;
      case 'ARCHIVED':
        return <Badge variant="error">Archived</Badge>;
      default:
        return <Badge variant="secondary">{status || 'Unknown'}</Badge>;
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col">
        <PlatformHeader />
        <div className="flex-1 flex items-center justify-center">
          <Loading size="lg" />
        </div>
      </div>
    );
  }

  if (error || !org) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col">
        <PlatformHeader />
        <main className="max-w-4xl mx-auto px-4 py-16 text-center">
          <Building2 className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-bold text-foreground">Organization not found</h2>
          <p className="text-sm text-muted-foreground mt-2">
            The requested organization does not exist or you do not have permission to view it.
          </p>
          <Link
            to="/app/platform"
            className="inline-flex items-center space-x-2 mt-6 text-sm text-primary hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Organization Directory</span>
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <PlatformHeader />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Navigation Breadcrumb */}
        <div className="mb-6">
          <Link
            to="/app/platform"
            className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center space-x-1.5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Organizations Directory</span>
          </Link>
        </div>

        {/* Header with Title and Lifecycle Controls */}
        <div className="bg-card border border-border rounded-xl p-6 mb-8 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center space-x-4">
              <div className="w-14 h-14 rounded-xl bg-muted border border-border flex items-center justify-center text-primary shadow-inner">
                <Building2 className="w-7 h-7" />
              </div>
              <div>
                <div className="flex items-center space-x-3">
                  <h1 className="text-2xl font-bold text-foreground">{org.name}</h1>
                  {getStatusBadge(org.status)}
                </div>
                <div className="flex items-center space-x-3 text-xs text-muted-foreground mt-1 font-mono">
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
                  className="border-border text-muted-foreground hover:text-rose-600 hover:border-rose-300 dark:hover:text-rose-400 dark:hover:border-rose-900/50 text-xs px-3.5 py-1.5 flex items-center space-x-1.5"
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
          <Card className="bg-card border-border shadow-sm">
            <CardHeader className="pb-3 border-b border-border">
              <CardTitle className="text-sm font-semibold text-foreground flex items-center space-x-2">
                <Building2 className="w-4 h-4 text-primary" />
                <span>Tenant Overview</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-4 text-xs">
              <div>
                <span className="text-muted-foreground block mb-0.5">Organization Name</span>
                <span className="text-foreground font-medium text-sm">{org.name}</span>
              </div>
              <div>
                <span className="text-muted-foreground block mb-0.5">Slug</span>
                <span className="text-foreground font-mono">{org.slug}</span>
              </div>
              <div>
                <span className="text-muted-foreground block mb-0.5">Registration Date</span>
                <span className="text-foreground flex items-center space-x-1.5 mt-0.5">
                  <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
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
                <span className="text-muted-foreground block mb-0.5">Last Updated</span>
                <span className="text-foreground flex items-center space-x-1.5 mt-0.5">
                  <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                  <span>{new Date(org.updated_at).toLocaleString()}</span>
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Column 2: Owner Contact */}
          <Card className="bg-card border-border shadow-sm">
            <CardHeader className="pb-3 border-b border-border">
              <CardTitle className="text-sm font-semibold text-foreground flex items-center space-x-2">
                <User className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <span>Owner & Primary Contact</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-4 text-xs">
              {org.owner ? (
                <>
                  <div>
                    <span className="text-muted-foreground block mb-0.5">Full Name</span>
                    <span className="text-foreground font-medium text-sm">
                      {org.owner.full_name}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block mb-0.5">Email Address</span>
                    <span className="text-foreground flex items-center space-x-1.5 mt-0.5">
                      <Mail className="w-3.5 h-3.5 text-muted-foreground" />
                      <a
                        href={`mailto:${org.owner.email}`}
                        className="text-primary hover:underline"
                      >
                        {org.owner.email}
                      </a>
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block mb-0.5">Owner User ID</span>
                    <span className="text-muted-foreground font-mono text-[11px]">
                      {org.owner.id}
                    </span>
                  </div>
                </>
              ) : (
                <div className="py-6 text-center text-muted-foreground">
                  No owner account attached.
                </div>
              )}
            </CardContent>
          </Card>

          {/* Column 3: Operational Activity */}
          <Card className="bg-card border-border shadow-sm">
            <CardHeader className="pb-3 border-b border-border">
              <CardTitle className="text-sm font-semibold text-foreground flex items-center space-x-2">
                <Flame className="w-4 h-4 text-amber-500" />
                <span>Operational Activity</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5 grid grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-muted/40 border border-border text-center">
                <Users className="w-5 h-5 text-primary mx-auto mb-1.5" />
                <div className="text-2xl font-bold text-foreground">{org.members_count}</div>
                <div className="text-[11px] text-muted-foreground uppercase mt-0.5 tracking-wider">
                  Active Members
                </div>
              </div>
              <div className="p-4 rounded-xl bg-muted/40 border border-border text-center">
                <Flame className="w-5 h-5 text-amber-500 mx-auto mb-1.5" />
                <div className="text-2xl font-bold text-foreground">{org.incidents_count}</div>
                <div className="text-[11px] text-muted-foreground uppercase mt-0.5 tracking-wider">
                  Total Incidents
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Recent Audit Activity Timeline */}
        <Card className="bg-card border-border shadow-sm">
          <CardHeader className="pb-3 border-b border-border">
            <CardTitle className="text-sm font-semibold text-foreground flex items-center space-x-2">
              <History className="w-4 h-4 text-primary" />
              <span>Administrative & Security Audit History</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            {!org.recent_audit_logs || org.recent_audit_logs.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-6">
                No recent administrative events recorded for this organization.
              </p>
            ) : (
              <div className="space-y-4">
                {org.recent_audit_logs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3.5 rounded-lg bg-muted/40 border border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-semibold text-foreground font-mono">
                          {log.action}
                        </span>
                        <span className="text-muted-foreground">by {log.actor_email}</span>
                      </div>
                      {log.changes && Object.keys(log.changes).length > 0 && (
                        <div className="mt-1 text-muted-foreground font-mono text-[11px]">
                          {typeof log.changes.reason === 'string'
                            ? `Reason: ${log.changes.reason}`
                            : JSON.stringify(log.changes)}
                        </div>
                      )}
                    </div>
                    <div className="text-muted-foreground whitespace-nowrap">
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
      {org && (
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
      )}
    </div>
  );
}
