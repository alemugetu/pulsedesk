/**
 * PlatformAdminGuard for PulseDesk.
 *
 * Route guard component that checks whether the current authenticated user has
 * platform staff (or superuser) authority before rendering children.
 *
 * Tenant-level RBAC roles (Owner, Admin, Member) do NOT grant access.
 * When the user lacks platform authority, renders an accessible Forbidden view
 * with navigation controls back to the application.
 *
 * Usage:
 *   <PlatformAdminGuard>
 *     <PlatformStatusPage />
 *   </PlatformAdminGuard>
 */

import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, ArrowLeft, Home } from 'lucide-react';
import { useAuth } from '../../features/auth/hooks/useAuth';
import { Button } from '../../components/ui/Button';
import { Loading } from '../../components/ui/Loading';

interface PlatformAdminGuardProps {
  /** If true, requires platform superuser specifically (is_superuser === true) */
  requireSuperuser?: boolean;
  /** Child elements to render when the user has platform authority */
  children: ReactNode;
}

export function PlatformAdminGuard({
  requireSuperuser = false,
  children,
}: PlatformAdminGuardProps) {
  const { authState } = useAuth();
  const navigate = useNavigate();

  // If auth is still loading, show loading indicator
  if (authState.isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center p-8">
        <Loading size="lg" text="Verifying platform authority..." />
      </div>
    );
  }

  const user = authState.user;
  const isSuperuser = Boolean(user?.is_superuser);
  const isStaff = Boolean(user?.is_staff || user?.is_superuser);

  const hasAccess = requireSuperuser ? isSuperuser : isStaff;

  if (hasAccess) {
    return <>{children}</>;
  }

  return (
    <div
      className="flex flex-col items-center justify-center py-16 px-4 text-center"
      role="alert"
      aria-live="assertive"
    >
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-destructive/10 text-destructive mb-6">
        <ShieldAlert className="h-8 w-8" />
      </div>

      <h1 className="text-2xl font-bold text-foreground mb-2">
        Platform Administrator Access Required
      </h1>

      <p className="text-sm text-muted-foreground max-w-md mb-2">
        {requireSuperuser
          ? 'This area requires platform superuser authority.'
          : 'This area is restricted to PulseDesk platform administrators.'}
      </p>

      <p className="text-xs text-muted-foreground/80 max-w-md mb-6">
        Organization roles and tenant-level memberships do not grant platform authority.
        Platform administrators must be provisioned at the infrastructure level.
      </p>

      <div className="flex items-center gap-3">
        <Button
          variant="outline"
          size="sm"
          onClick={() => navigate(-1)}
          aria-label="Go back to previous page"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Go Back
        </Button>

        <Button
          variant="primary"
          size="sm"
          onClick={() => navigate('/app')}
          aria-label="Go to application home"
        >
          <Home className="h-4 w-4 mr-2" />
          App Home
        </Button>
      </div>
    </div>
  );
}
