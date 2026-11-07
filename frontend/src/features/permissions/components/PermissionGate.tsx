/**
 * PermissionGate / Can Component
 *
 * Declaratively gates rendering of UI elements, actions, buttons, or pages
 * based on the authenticated user's permissions in the current organization.
 *
 * If the user lacks permission:
 * - By default: renders `fallback` (or null if omitted).
 * - If `renderDisabled: true`: clones or wraps child with disabled styling & tooltip.
 */

import React, { type ReactNode } from 'react';
import { usePermissions } from '../hooks/usePermissions';

export interface PermissionGateProps {
  /** Single permission string to check (e.g. 'incident.create') */
  permission?: string;
  /** Array of permissions to check */
  permissions?: string[];
  /** When true with multiple permissions, requires all. Defaults to false (any). */
  requireAll?: boolean;
  /** Fallback content rendered when permission check fails (when renderDisabled is false) */
  fallback?: ReactNode;
  /** When true, renders children in disabled visual state instead of unmounting */
  renderDisabled?: boolean;
  /** Tooltip or title explaining why the action is disabled */
  disabledTooltip?: string;
  children: ReactNode;
}

export function PermissionGate({
  permission,
  permissions,
  requireAll = false,
  fallback = null,
  renderDisabled = false,
  disabledTooltip = 'You do not have permission to perform this action.',
  children,
}: PermissionGateProps) {
  const { hasPermission, hasAnyPermission, hasAllPermissions } = usePermissions();

  let isAllowed = true;

  if (permission) {
    isAllowed = hasPermission(permission);
  } else if (permissions && permissions.length > 0) {
    isAllowed = requireAll ? hasAllPermissions(permissions) : hasAnyPermission(permissions);
  }

  if (isAllowed) {
    return <>{children}</>;
  }

  if (renderDisabled) {
    // If child is a valid React element, we can clone it with disabled prop and tooltip
    if (React.isValidElement(children)) {
      const childProps = (children.props as Record<string, unknown>) || {};
      const childClassName = (childProps.className as string) || '';

      return React.cloneElement(children as React.ReactElement<Record<string, unknown>>, {
        disabled: true,
        'aria-disabled': 'true',
        title: disabledTooltip,
        className: `${childClassName} opacity-50 cursor-not-allowed pointer-events-none`.trim(),
        onClick: (e: React.MouseEvent) => {
          e.preventDefault();
          e.stopPropagation();
        },
      });
    }

    return (
      <span
        className="inline-flex opacity-50 cursor-not-allowed pointer-events-none"
        title={disabledTooltip}
        aria-disabled="true"
      >
        {children}
      </span>
    );
  }

  return <>{fallback}</>;
}

/**
 * Convenient semantic alias for PermissionGate:
 * <Can permission="settings.manage">...</Can>
 */
export const Can = PermissionGate;

