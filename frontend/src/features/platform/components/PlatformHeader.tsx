/**
 * Platform Administration Header Navigation Bar.
 * Phase 01B - Platform Organization Control & Management.
 */

import { Activity, ArrowLeft, Building2, ShieldCheck, Users } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { useAuth } from '../../auth/hooks/useAuth';

export function PlatformHeader() {
  const { authState } = useAuth();
  const location = useLocation();
  const user = authState.user;

  const isOrgsActive =
    location.pathname === '/app/platform' ||
    location.pathname.startsWith('/app/platform/organizations');
  const isAdminsActive = location.pathname.startsWith('/app/platform/administrators');
  const isStatusActive = location.pathname === '/app/platform/status';

  return (
    <header className="bg-slate-900 border-b border-slate-800 text-slate-100 shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Brand & Platform Tag */}
          <div className="flex items-center space-x-4">
            <Link to="/app/platform" className="flex items-center space-x-2">
              <div className="w-9 h-9 rounded-lg bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center shadow-lg shadow-indigo-500/25">
                <ShieldCheck className="w-5 h-5 text-white" />
              </div>
              <div>
                <span className="font-bold text-lg tracking-tight bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
                  PulseDesk
                </span>
                <span className="ml-2 text-xs font-semibold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                  Platform Admin
                </span>
              </div>
            </Link>

            {/* Nav Tabs */}
            <nav className="hidden md:flex items-center space-x-1 ml-6">
              <Link
                to="/app/platform"
                className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center space-x-1.5 ${
                  isOrgsActive
                    ? 'bg-slate-800 text-white border border-slate-700'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                <Building2 className="w-4 h-4" />
                <span>Organizations</span>
              </Link>
              {user?.is_superuser && (
                <Link
                  to="/app/platform/administrators"
                  className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center space-x-1.5 ${
                    isAdminsActive
                      ? 'bg-slate-800 text-white border border-slate-700'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  <span>Administrators</span>
                </Link>
              )}
              <Link
                to="/app/platform/status"
                className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center space-x-1.5 ${
                  isStatusActive
                    ? 'bg-slate-800 text-white border border-slate-700'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                <Activity className="w-4 h-4" />
                <span>Authority Status</span>
              </Link>
            </nav>
          </div>

          {/* User authority badge & return link */}
          <div className="flex items-center space-x-4">
            {user?.is_superuser ? (
              <Badge variant="secondary" className="bg-purple-900/60 text-purple-300 border border-purple-700">
                Superuser
              </Badge>
            ) : user?.is_staff ? (
              <Badge variant="secondary" className="bg-blue-900/60 text-blue-300 border border-blue-700">
                Platform Staff
              </Badge>
            ) : null}

            <Link
              to="/app"
              className="text-xs text-slate-400 hover:text-slate-200 flex items-center space-x-1 transition-colors px-2.5 py-1.5 rounded-md hover:bg-slate-800/60 border border-transparent hover:border-slate-700"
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
