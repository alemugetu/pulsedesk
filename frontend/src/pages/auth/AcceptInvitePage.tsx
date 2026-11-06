/**
 * AcceptInvitePage - Team & Organization Invitation landing page.
 *
 * Handles invite links sent to users:
 * - `/accept-invite?org=<orgId>`
 * - `/app/accept-invite?org=<orgId>`
 *
 * Supports both unauthenticated users (prompting them to sign in or register)
 * and authenticated users (activating the invited workspace and entering /app).
 */

import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import {
  Users,
  CheckCircle2,
  LogIn,
  UserPlus,
  ArrowRight,
  Building2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../features/auth/hooks/useAuth';
import { useOptionalOrganizationContext } from '../../features/organizations/context/organizationContextDef';
import { getOrganizations } from '../../features/organizations/services/organizationService';
import { OrganizationBrand } from '../../features/organizations/components/OrganizationBrand';
import type { Organization } from '../../features/organizations/types/organization';
import { AuthLayout } from '../../features/auth/components/AuthLayout';
import { AuthCard } from '../../features/auth/components/AuthCard';
import { Button } from '../../components/ui/Button';

export function AcceptInvitePage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { authState, logout } = useAuth();
  const orgContext = useOptionalOrganizationContext();

  const orgId = searchParams.get('org');
  const emailParam = searchParams.get('email');

  const [loading, setLoading] = useState(true);
  const [targetOrg, setTargetOrg] = useState<Organization | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function evaluateInvitation() {
      if (authState.isLoading) {
        return;
      }

      if (!authState.isAuthenticated) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        const orgs = await getOrganizations();
        if (!isMounted) return;

        if (orgId) {
          const matched = orgs.find((o) => o.id === orgId);
          if (matched) {
            setTargetOrg(matched);
            if (orgContext?.selectOrganization) {
              orgContext.selectOrganization(matched);
            }
          } else if (orgs.length > 0) {
            // User has organizations, but this specific one is not in their list
            setTargetOrg(orgs[0]);
          }
        } else if (orgs.length > 0) {
          setTargetOrg(orgs[0]);
          if (orgContext?.selectOrganization) {
            orgContext.selectOrganization(orgs[0]);
          }
        }
      } catch (err) {
        if (!isMounted) return;
        setError(err instanceof Error ? err.message : 'Failed to retrieve workspace details.');
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    evaluateInvitation();

    return () => {
      isMounted = false;
    };
  }, [authState.isAuthenticated, authState.isLoading, orgId, orgContext]);

  // Loading state
  if (authState.isLoading || loading) {
    return (
      <AuthLayout>
        <AuthCard title="Checking Invitation" description="Please wait while we verify your invitation details...">
          <div className="flex flex-col items-center justify-center py-10 space-y-4">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Connecting to workspace...</p>
          </div>
        </AuthCard>
      </AuthLayout>
    );
  }

  // Unauthenticated user
  if (!authState.isAuthenticated) {
    const returnUrl = encodeURIComponent(location.pathname + location.search);
    return (
      <AuthLayout>
        <AuthCard
          title="Team Workspace Invitation"
          description="You have been invited to collaborate on PulseDesk."
        >
          <div className="space-y-6">
            <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 flex items-start gap-3.5">
              <div className="p-2.5 rounded-lg bg-primary/10 text-primary shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-semibold text-foreground">Join Your Team</h4>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Sign in with your existing account or create a new password to access incidents, SLAs, and operational workflows.
                </p>
                {emailParam && (
                  <p className="text-xs font-medium text-primary mt-1">
                    Invited address: <span className="underline">{emailParam}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <Button
                variant="primary"
                className="w-full justify-center"
                onClick={() => navigate(`/login?redirect=${returnUrl}`)}
              >
                <LogIn className="w-4 h-4 mr-2" />
                Sign In to Join Workspace
              </Button>

              <Button
                variant="outline"
                className="w-full justify-center"
                onClick={() => navigate(`/register?redirect=${returnUrl}`)}
              >
                <UserPlus className="w-4 h-4 mr-2" />
                Create New Account
              </Button>
            </div>

            <div className="text-center text-xs text-muted-foreground pt-2">
              Need help? Contact your workspace administrator for an updated link.
            </div>
          </div>
        </AuthCard>
      </AuthLayout>
    );
  }

  // Authenticated user with matched organization
  return (
    <AuthLayout>
      <AuthCard
        title={targetOrg ? `Welcome to ${targetOrg.name}!` : 'Invitation Accepted'}
        description="Your workspace membership is verified and active."
      >
        <div className="space-y-6">
          {error && (
            <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="p-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5 flex items-start gap-3.5">
            <div className="p-2.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              {targetOrg ? (
                <OrganizationBrand
                  organizationId={targetOrg.id}
                  organizationName={targetOrg.name}
                  size="md"
                  nameClassName="text-sm font-semibold text-foreground"
                />
              ) : (
                <h4 className="text-sm font-semibold text-foreground">
                  Workspace Connected
                </h4>
              )}
              <p className="text-xs text-muted-foreground leading-relaxed">
                You are currently signed in as <span className="font-medium text-foreground">{authState.user?.email}</span>. You have access to this workspace.
              </p>
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <Button
              variant="primary"
              className="w-full justify-center"
              onClick={() => navigate('/app')}
            >
              Enter Workspace Dashboard
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>

            <Button
              variant="outline"
              className="w-full justify-center"
              onClick={() => navigate('/app/incidents')}
            >
              <Building2 className="w-4 h-4 mr-2" />
              View Incidents
            </Button>
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground pt-3 border-t border-border">
            <span>Signed in as {authState.user?.email}</span>
            <button
              type="button"
              onClick={() => logout()}
              className="text-primary hover:underline font-medium"
            >
              Switch Account
            </button>
          </div>
        </div>
      </AuthCard>
    </AuthLayout>
  );
}
