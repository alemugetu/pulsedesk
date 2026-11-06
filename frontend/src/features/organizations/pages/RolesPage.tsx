/**
 * RolesPage component.
 *
 * Role (RBAC) management page for PulseDesk.
 *
 * Implements strict role & permission visibility:
 * - Regular members only see their assigned role and its associated permissions.
 * - Only authorized administrators with `role.manage` can inspect other organization
 *   roles or create/edit/delete custom roles.
 * - System roles cannot be modified or deleted.
 * - Permission selection is driven by the authoritative PERMISSION_CODENAMES list.
 */

import { useState } from 'react';
import {
  Shield,
  Lock,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  AlertCircle,
  UserCheck,
  Eye,
} from 'lucide-react';
import { useCurrentOrganization } from '../context/organizationContextDef';
import { usePermissions } from '../../permissions';
import {
  useOrganizationRoles,
  useCreateRole,
  useUpdateRole,
  useDeleteRole,
} from '../hooks/useOrganizationRoles';
import { PERMISSION_CODENAMES, getPermissionLabel } from '../types/role';
import type { Role } from '../types/role';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { EmptyState } from '../../../components/ui/EmptyState';
import { cn } from '../../../utils/cn';

export function RolesPage() {
  const organization = useCurrentOrganization();
  const orgId = organization?.id ?? '';
  const { hasPermission, currentUserRole, currentRoleSlug } = usePermissions();
  const canManage = hasPermission('role.manage');
  const canViewAll = canManage || hasPermission('role.view');

  const { data: roles = [], isLoading, error, refetch } = useOrganizationRoles(orgId, {
    enabled: Boolean(orgId && canViewAll),
  });
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<Role | null>(null);
  const [viewScope, setViewScope] = useState<'all' | 'my'>(canManage ? 'all' : 'my');

  if (!organization) {
    return (
      <div className="space-y-6">
        <Header />
        <Card>
          <CardContent>
            <EmptyState
              title="Select an organization"
              description="Select an organization to manage its roles and permissions."
              icon={<Shield className="h-8 w-8" aria-hidden="true" />}
            />
          </CardContent>
        </Card>
      </div>
    );
  }

  // Derive the current user's active role from the loaded roles list or context
  const myRole =
    roles.find((r) => r.id === currentUserRole?.id || r.slug === currentRoleSlug) ||
    currentUserRole;

  // Enforce role visibility: unauthorized users can only see their assigned role
  const displayRoles = canManage
    ? viewScope === 'my'
      ? myRole
        ? [myRole]
        : []
      : roles
    : myRole
    ? [myRole]
    : [];

  return (
    <div className="space-y-6">
      <Header
        canManage={canManage}
        onCreate={canManage ? () => setShowCreate(true) : undefined}
      />

      {/* Role Visibility Notice for Regular Members */}
      {!canManage && (
        <div className="p-3 bg-muted/60 border border-border/80 rounded-lg text-xs text-muted-foreground flex items-center gap-2">
          <Lock className="w-4 h-4 text-muted-foreground shrink-0" />
          <span>
            You are viewing your assigned role and permissions. Viewing or managing other organization
            roles requires the <code>role.manage</code> permission.
          </span>
        </div>
      )}

      {/* Scope Switcher for Managers */}
      {canManage && roles.length > 0 && (
        <div className="flex items-center gap-1.5 p-1 bg-muted/50 rounded-xl border border-border/80 w-fit">
          <button
            type="button"
            onClick={() => setViewScope('all')}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all',
              viewScope === 'all'
                ? 'bg-card text-foreground font-semibold shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Eye className="w-3.5 h-3.5 text-primary" />
            <span>All Organization Roles ({roles.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setViewScope('my')}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all',
              viewScope === 'my'
                ? 'bg-card text-foreground font-semibold shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>My Assigned Role</span>
          </button>
        </div>
      )}

      {canManage && (showCreate || editing) && (
        <RoleForm
          role={editing}
          orgId={orgId}
          onCancel={() => {
            setShowCreate(false);
            setEditing(null);
          }}
          onSaved={() => {
            setShowCreate(false);
            setEditing(null);
            refetch();
          }}
        />
      )}

      {isLoading && (
        <div className="flex justify-center py-16" role="status" aria-live="polite">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      )}

      {error && (
        <div className="flex flex-col items-center justify-center py-16" role="alert">
          <AlertCircle className="h-8 w-8 text-destructive mb-4" />
          <p className="text-sm text-destructive font-medium">Failed to load roles</p>
          <p className="text-xs text-muted-foreground mt-1">
            {error instanceof Error ? error.message : 'Unknown error'}
          </p>
          <Button className="mt-4" size="sm" variant="outline" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      )}

      {!isLoading && !error && displayRoles.length === 0 && (
        <Card>
          <CardContent>
            <EmptyState
              title={canManage ? 'No roles found' : 'No assigned role found'}
              description={
                canManage
                  ? 'Create a custom role to grant a specific set of permissions.'
                  : 'Your account does not have an active role assigned in this organization.'
              }
              icon={<Shield className="h-8 w-8" aria-hidden="true" />}
            />
          </CardContent>
        </Card>
      )}

      {!isLoading && !error && displayRoles.length > 0 && (
        <div className="space-y-3">
          {displayRoles.map((role) => (
            <RoleRow
              key={role.id}
              role={role}
              orgId={orgId}
              canManage={canManage}
              isMyRole={Boolean(
                myRole && (role.id === myRole.id || role.slug === myRole.slug)
              )}
              onEdit={() => {
                setEditing(role);
                setShowCreate(false);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function Header({
  canManage = false,
  onCreate,
}: {
  canManage?: boolean;
  onCreate?: () => void;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          {canManage ? 'Roles & Permissions' : 'Your Role & Permissions'}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {canManage
            ? 'Manage organization roles and configure RBAC permission entitlements.'
            : 'View the access levels and permissions granted to your account in this organization.'}
        </p>
      </div>
      {canManage && onCreate && (
        <Button onClick={onCreate}>
          <Plus className="w-4 h-4 mr-2" /> New Role
        </Button>
      )}
    </div>
  );
}

function RoleRow({
  role,
  orgId,
  canManage,
  isMyRole,
  onEdit,
}: {
  role: Role;
  orgId: string;
  canManage: boolean;
  isMyRole: boolean;
  onEdit: () => void;
}) {
  const deleteRole = useDeleteRole(orgId);
  const [confirming, setConfirming] = useState(false);

  const handleDelete = async () => {
    try {
      await deleteRole.mutateAsync(role.id);
    } catch {
      setConfirming(false);
    }
  };

  return (
    <Card className={cn(isMyRole && 'border-primary/40 shadow-xs')}>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary flex-shrink-0">
              {role.is_system_role ? (
                <Lock className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Shield className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle className="text-lg">{role.name}</CardTitle>
                {role.is_system_role && <Badge variant="secondary">System</Badge>}
                {isMyRole && (
                  <Badge className="bg-primary/10 text-primary border-primary/20">
                    Your Assigned Role
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">{role.slug}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {canManage && !role.is_system_role && (
              <>
                <Button variant="outline" size="sm" onClick={onEdit} aria-label={`Edit ${role.name}`}>
                  <Pencil className="w-4 h-4 mr-1" /> Edit
                </Button>
                {confirming ? (
                  <>
                    <Button variant="destructive" size="sm" onClick={handleDelete} isLoading={deleteRole.isPending}>
                      Confirm
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
                      Cancel
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirming(true)}
                    aria-label={`Delete ${role.name}`}
                  >
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      </CardHeader>
      {role.description && (
        <CardContent className="pb-2">
          <p className="text-sm text-muted-foreground">{role.description}</p>
        </CardContent>
      )}
      <CardContent>
        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
          Permissions ({role.permissions.length})
        </p>
        {role.permissions.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {role.permissions.map((perm) => (
              <span
                key={perm}
                className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-muted text-muted-foreground"
                title={perm}
              >
                {getPermissionLabel(perm)}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No permissions.</p>
        )}
      </CardContent>
    </Card>
  );
}

interface RoleFormProps {
  role: Role | null;
  orgId: string;
  onCancel: () => void;
  onSaved: () => void;
}

function RoleForm({ role, orgId, onCancel, onSaved }: RoleFormProps) {
  const createRole = useCreateRole(orgId);
  const updateRole = useUpdateRole(orgId);
  const [name, setName] = useState(role?.name ?? '');
  const [description, setDescription] = useState(role?.description ?? '');
  const [permissions, setPermissions] = useState<string[]>(role?.permissions ?? []);
  const [error, setError] = useState<string | null>(null);

  const togglePermission = (code: string) => {
    setPermissions((prev) =>
      prev.includes(code) ? prev.filter((p) => p !== code) : [...prev, code]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Role name is required');
      return;
    }
    try {
      if (role) {
        await updateRole.mutateAsync({
          roleId: role.id,
          data: { name: name.trim(), description: description.trim(), permissions },
        });
      } else {
        await createRole.mutateAsync({ name: name.trim(), description: description.trim(), permissions });
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save role');
    }
  };

  const busy = createRole.isPending || updateRole.isPending;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{role ? 'Edit Role' : 'Create Role'}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded-md bg-destructive/10 text-destructive text-sm" role="alert">
              {error}
            </div>
          )}
          <div>
            <label htmlFor="role-name" className="block text-sm font-medium mb-1">
              Name
            </label>
            <Input
              id="role-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Incident Commander"
              required
            />
          </div>
          <div>
            <label htmlFor="role-desc" className="block text-sm font-medium mb-1">
              Description
            </label>
            <Input
              id="role-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short summary of responsibilities"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-2">Permissions</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-64 overflow-y-auto p-2 border rounded-md">
              {PERMISSION_CODENAMES.map((code) => {
                const checked = permissions.includes(code);
                return (
                  <label
                    key={code}
                    className="flex items-center space-x-2 text-xs p-1 rounded hover:bg-muted cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePermission(code)}
                      className="rounded border-gray-300"
                    />
                    <span className="truncate" title={code}>
                      {getPermissionLabel(code)}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy}>
              {role ? 'Save Changes' : 'Create Role'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
