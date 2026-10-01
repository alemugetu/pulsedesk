/**
 * PlatformStatusPage for PulseDesk Phase 01A.
 *
 * Minimal verification view for platform administration authority.
 * Verifies backend platform authorization at /api/v1/platform/auth/status/.
 */

import { useEffect, useState } from 'react';
import { ShieldCheck, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '../../features/auth/hooks/useAuth';
import { api } from '../../api/client';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Loading } from '../../components/ui/Loading';

interface PlatformStatusResponse {
  user_id: string;
  email: string;
  is_staff: boolean;
  is_superuser: boolean;
  message: string;
}

export function PlatformStatusPage() {
  const { authState } = useAuth();
  const [data, setData] = useState<PlatformStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    async function checkPlatformAuth() {
      try {
        setLoading(true);
        const res = await api.get<PlatformStatusResponse>(
          '/api/v1/platform/auth/status/'
        );
        if (isMounted) {
          setData(res);
          setError(null);
        }
      } catch (err: unknown) {
        if (isMounted) {
          setError(
            err instanceof Error ? err.message : 'Failed to verify platform authority'
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    checkPlatformAuth();
    return () => {
      isMounted = false;
    };
  }, []);

  const user = authState.user;

  return (
    <div className="container max-w-4xl mx-auto py-8 px-4 space-y-6">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            Platform Administration
          </h1>
          <p className="text-sm text-muted-foreground">
            Startup Capability 01A — Platform Authentication Foundation
          </p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Frontend Session Authority Card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center justify-between">
              <span>Client Session Authority</span>
              <Badge variant="secondary">Frontend State</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div>
              <span className="text-muted-foreground">Authenticated User:</span>
              <p className="font-medium text-foreground">{user?.email}</p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <span className="text-muted-foreground">is_staff:</span>
                <p className="font-semibold text-foreground">
                  {user?.is_staff ? (
                    <span className="text-emerald-600 dark:text-emerald-400">True</span>
                  ) : (
                    <span className="text-muted-foreground">False</span>
                  )}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">is_superuser:</span>
                <p className="font-semibold text-foreground">
                  {user?.is_superuser ? (
                    <span className="text-emerald-600 dark:text-emerald-400">True</span>
                  ) : (
                    <span className="text-muted-foreground">False</span>
                  )}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Backend Authority Verification Card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center justify-between">
              <span>Backend API Verification</span>
              <Badge variant="default">/api/v1/platform/auth/status/</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {loading && <Loading size="sm" text="Querying platform endpoint..." />}
            {error && (
              <div className="flex items-center gap-2 text-destructive">
                <AlertCircle className="h-4 w-4" />
                <span>{error}</span>
              </div>
            )}
            {data && (
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-medium">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{data.message}</span>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-muted-foreground">Server Staff Check:</span>
                    <p className="font-semibold text-foreground">
                      {data.is_staff ? 'Verified Staff' : 'Not Staff'}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Server Superuser Check:</span>
                    <p className="font-semibold text-foreground">
                      {data.is_superuser ? 'Verified Superuser' : 'Not Superuser'}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="rounded-lg border border-border bg-card p-4 text-xs text-muted-foreground">
        <strong>Phase 01A Boundary Confirmation:</strong> This view establishes and verifies the
        platform authentication and authorization foundation. Full platform organization controls,
        administrator management, and tenant metrics will be integrated in Phase 01B.
      </div>
    </div>
  );
}
