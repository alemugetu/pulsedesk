/**
 * Centralized permissions hook for PulseDesk.
 *
 * Provides reusable permission checks and current role metadata
 * across all frontend components without duplicating logic.
 */

import { useCallback, useContext } from 'react';
import { useOrganizationContext, type OrganizationContextValue } from '../../organizations/context/organizationContextDef';
import { AuthContext } from '../../auth/hooks/authContextDef';
import type { Role } from '../../organizations/types/role';

export interface UsePermissionsResult {
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (permissions: string[]) => boolean;
  hasAllPermissions: (permissions: string[]) => boolean;
  userPermissions: string[];
  currentRole: Role | null;
  currentUserRole: Role | null;
  currentRoleSlug: string | null;
  isStaff: boolean;
}

export function usePermissions(): UsePermissionsResult {
  let orgContext: OrganizationContextValue | undefined;
  try {
    orgContext = useOrganizationContext();
  } catch {
    orgContext = undefined;
  }

  const authContext = useContext(AuthContext);
  const authState = authContext?.authState;

  const isStaff = Boolean(authState?.user?.is_staff || authState?.user?.is_superuser);
  const userPermissions = orgContext?.userPermissions ?? [];
  const currentRole = orgContext?.currentUserRole ?? null;
  const currentRoleSlug = orgContext?.getCurrentRole ? orgContext.getCurrentRole() : null;

  const hasPermission = useCallback(
    (permission: string): boolean => {
      if (isStaff) return true;
      if (!orgContext || typeof orgContext.hasPermission !== 'function') return false;
      return orgContext.hasPermission(permission);
    },
    [isStaff, orgContext]
  );

  const hasAnyPermission = useCallback(
    (permissions: string[]): boolean => {
      if (isStaff) return true;
      if (!permissions || permissions.length === 0) return true;
      return permissions.some((perm) => hasPermission(perm));
    },
    [isStaff, hasPermission]
  );

  const hasAllPermissions = useCallback(
    (permissions: string[]): boolean => {
      if (isStaff) return true;
      if (!permissions || permissions.length === 0) return true;
      return permissions.every((perm) => hasPermission(perm));
    },
    [isStaff, hasPermission]
  );

  return {
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
    userPermissions,
    currentRole,
    currentUserRole: currentRole,
    currentRoleSlug,
    isStaff,
  };
}
