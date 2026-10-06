/**
 * Platform Administration Header Navigation Bar.
 * Phase 01B - Platform Organization Control & Management.
 * Phase 01C & Theme System Integration.
 */

import { Activity, ArrowLeft, Building2, Layers, ShieldCheck, Users } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { useAuth } from '../../auth/hooks/useAuth';

export function PlatformHeader() {
  const { authState } = useAuth();
  const location = useLocation();
  const user = authState.user;

  const isOrgsActive =
    (location.pathname === '/app/platform' ||
    location.pathname.startsWith('/app/platform/organizations')) &&
    !location.pathname.startsWith('/app/platform/plans');
  const isPlansActive = location.pathname.startsWith('/app/platform/plans');
  const isAdminsActive = location.pathname.startsWith('/app/platform/administrators');
  const isHealthActive =
    location.pathname === '/app/platform/health' ||
    location.pathname.startsWith('/app/platform/health');
  const isStatusActive = location.pathname === '/app/platform/status';

  return (
    <header className="sticky top-0 z-40 bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/60 border-b border-border text-foreground shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Brand & Platform Tag */}
          <div className="flex items-center space-x-4">
            <Link to="/app/platform" className="flex items-center space-x-2" aria-label="PulseDesk Platform Admin">
              <div className="w-9 h-9 rounded-lg bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center shadow-lg shadow-indigo-500/25">
                <ShieldCheck className="w-5 h-5 text-white" />
              </div>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                Platform Admin
              </span>
            </Link>

            {/* Nav Tabs */}
            <nav className="hidden md:flex items-center space-x-1 ml-6">
              <Link
                to="/app/platform"
                className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center space-x-1.5 ${isOrgsActive
                  ? 'bg-accent text-accent-foreground border border-border font-semibold shadow-xs'
                  : 'text-muted-foreground hover:text-foreground hover:bg-accent/60'
                  }`}
              >
                <Building2 className="w-4 h-4" />
                <span>Organizations</span>
              </Link>
              <Link
                to="/app/platform/plans"
                className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center space-x-1.5 ${isPlansActive
                  ? 'bg-accent text-accent-foreground border border-border font-semibold shadow-xs'
                  : 'text-muted-foreground hover:text-foreground hover:bg-accent/60'
                  }`}
              >
                <Layers className="w-4 h-4" />
                <span>Plans & Pricing</span>
              </Link>
              {user?.is_superuser && (
                <Link
                  to="/app/platform/administrators"
                  className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center space-x-1.5 ${isAdminsActive
                    ? 'bg-accent text-accent-foreground border border-border font-semibold shadow-xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-accent/60'
                    }`}
                >
                  <Users className="w-4 h-4" />
                  <span>Administrators</span>
                </Link>
              )}
              <Link
                to="/app/platform/health"
                className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center space-x-1.5 ${isHealthActive
                  ? 'bg-accent text-accent-foreground border border-border font-semibold shadow-xs'
                  : 'text-muted-foreground hover:text-foreground hover:bg-accent/60'
                  }`}
              >
                <Activity className="w-4 h-4" />
                <span>Platform Health</span>
              </Link>
              <Link
                to="/app/platform/status"
                className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center space-x-1.5 ${isStatusActive
                  ? 'bg-accent text-accent-foreground border border-border font-semibold shadow-xs'
                  : 'text-muted-foreground hover:text-foreground hover:bg-accent/60'
                  }`}
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Authority Status</span>
              </Link>
            </nav>
          </div>

          {/* User authority badge, theme switcher, & return link */}
          <div className="flex items-center space-x-3">
            {user?.is_superuser ? (
              <Badge
                variant="secondary"
                className="bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300 border border-purple-300 dark:border-purple-700"
              >
                Superuser
              </Badge>
            ) : user?.is_staff ? (
              <Badge
                variant="secondary"
                className="bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300 border border-blue-300 dark:border-blue-700"
              >
                Platform Staff
              </Badge>
            ) : null}

            <Link
              to="/app"
              className="text-xs text-muted-foreground hover:text-foreground flex items-center space-x-1 transition-colors px-2.5 py-1.5 rounded-md hover:bg-accent/60 border border-transparent hover:border-border"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to App</span>
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
