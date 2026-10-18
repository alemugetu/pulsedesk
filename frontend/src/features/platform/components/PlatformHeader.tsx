/**
 * Platform Administration Header Navigation Bar.
 * Phase 01B - Platform Organization Control & Management.
 * Phase 01C & Theme System Integration.
 */

import { useState } from 'react';
import { Activity, ArrowLeft, Bell, Layers, Menu, Receipt, ShieldCheck, Users, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { useAuth } from '../../auth/hooks/useAuth';

export function PlatformHeader() {
  const { authState } = useAuth();
  const location = useLocation();
  const user = authState.user;
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [prevPathname, setPrevPathname] = useState(location.pathname);

  // Close mobile navigation drawer whenever route location changes
  if (prevPathname !== location.pathname) {
    setPrevPathname(location.pathname);
    setIsMobileMenuOpen(false);
  }

  const isOrgsActive =
    (location.pathname === '/app/platform' ||
    location.pathname.startsWith('/app/platform/organizations')) &&
    !location.pathname.startsWith('/app/platform/plans') &&
    !location.pathname.startsWith('/app/platform/billing') &&
    !location.pathname.startsWith('/app/platform/notifications');
  const isPlansActive = location.pathname.startsWith('/app/platform/plans');
  const isBillingActive = location.pathname.startsWith('/app/platform/billing');
  const isNotificationsActive = location.pathname.startsWith('/app/platform/notifications');
  const isAdminsActive = location.pathname.startsWith('/app/platform/administrators');
  const isHealthActive =
    location.pathname === '/app/platform/health' ||
    location.pathname.startsWith('/app/platform/health');
  const isStatusActive = location.pathname === '/app/platform/status';

  const navLinks = [
    {
      to: '/app/platform/plans',
      label: 'Plans & Pricing',
      icon: <Layers className="w-4 h-4 shrink-0" />,
      isActive: isPlansActive,
    },
    {
      to: '/app/platform/billing',
      label: 'Billing & Ledger',
      icon: <Receipt className="w-4 h-4 shrink-0" />,
      isActive: isBillingActive,
    },
    {
      to: '/app/platform/notifications',
      label: 'Communications',
      icon: <Bell className="w-4 h-4 shrink-0" />,
      isActive: isNotificationsActive,
    },
    ...(user?.is_superuser
      ? [
          {
            to: '/app/platform/administrators',
            label: 'Administrators',
            icon: <Users className="w-4 h-4 shrink-0" />,
            isActive: isAdminsActive,
          },
        ]
      : []),
    {
      to: '/app/platform/health',
      label: 'Platform Health',
      icon: <Activity className="w-4 h-4 shrink-0" />,
      isActive: isHealthActive,
    },
    {
      to: '/app/platform/status',
      label: 'Authority Status',
      icon: <ShieldCheck className="w-4 h-4 shrink-0" />,
      isActive: isStatusActive,
    },
  ];

  return (
    <header className="sticky top-0 z-40 bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/60 border-b border-border text-foreground shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Brand & Platform Tag */}
          <div className="flex items-center space-x-3 sm:space-x-4">
            <Link
              to="/app/platform"
              className={`flex items-center space-x-2 px-2.5 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                isOrgsActive
                  ? 'bg-accent text-accent-foreground border border-border font-semibold shadow-xs'
                  : 'text-muted-foreground hover:text-foreground hover:bg-accent/60'
              }`}
              aria-label="PulseDesk Platform Admin"
            >
              <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center shadow-md shadow-indigo-500/25 shrink-0 text-white">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <span className="font-semibold tracking-tight">
                Platform Admin
              </span>
            </Link>

            {/* Desktop Nav Tabs */}
            <nav className="hidden md:flex items-center space-x-1 ml-2 lg:ml-4" aria-label="Platform navigation">
              {navLinks.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center space-x-1.5 ${
                    link.isActive
                      ? 'bg-accent text-accent-foreground border border-border font-semibold shadow-xs'
                      : 'text-muted-foreground hover:text-foreground hover:bg-accent/60'
                  }`}
                >
                  {link.icon}
                  <span>{link.label}</span>
                </Link>
              ))}
            </nav>
          </div>


          {/* Right Header Area: Authority badge, Back to App, & Mobile Menu Button */}
          <div className="flex items-center space-x-2 sm:space-x-3">
            {/* Desktop Authority Badge */}
            <div className="hidden sm:block">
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
            </div>

            {/* Back to App Link */}
            <Link
              to="/app"
              className="text-xs text-muted-foreground hover:text-foreground flex items-center space-x-1 transition-colors px-2 sm:px-2.5 py-1.5 rounded-md hover:bg-accent/60 border border-transparent hover:border-border"
              title="Return to tenant application"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">Back to App</span>
              <span className="xs:hidden">App</span>
            </Link>

            {/* Mobile Hamburger Toggle Button */}
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="md:hidden p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary/20"
              aria-label={isMobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={isMobileMenuOpen}
            >
              {isMobileMenuOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <Menu className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Navigation Dropdown Drawer */}
      {isMobileMenuOpen && (
        <div className="md:hidden border-t border-border bg-card/98 backdrop-blur-md px-4 pt-3 pb-4 shadow-xl animate-in slide-in-from-top-2 duration-200">
          {/* User info banner on mobile */}
          <div className="flex items-center justify-between pb-3 mb-2 border-b border-border text-xs text-muted-foreground">
            <span className="truncate max-w-[200px]">{user?.email}</span>
            {user?.is_superuser ? (
              <Badge
                variant="secondary"
                className="bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300 text-[10px]"
              >
                Superuser
              </Badge>
            ) : user?.is_staff ? (
              <Badge
                variant="secondary"
                className="bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300 text-[10px]"
              >
                Platform Staff
              </Badge>
            ) : null}
          </div>

          {/* Mobile Navigation Links */}
          <nav className="space-y-1" aria-label="Mobile platform navigation">
            <Link
              to="/app/platform"
              onClick={() => setIsMobileMenuOpen(false)}
              className={`flex items-center space-x-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                isOrgsActive
                  ? 'bg-primary/10 text-primary font-semibold border border-primary/20'
                  : 'text-muted-foreground hover:text-foreground hover:bg-accent/60'
              }`}
            >
              <div
                className={`p-1.5 rounded-md ${
                  isOrgsActive ? 'bg-primary/20 text-primary' : 'bg-muted text-muted-foreground'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
              </div>
              <span>Platform Admin</span>
            </Link>
            {navLinks.map((link) => (

              <Link
                key={link.to}
                to={link.to}
                onClick={() => setIsMobileMenuOpen(false)}
                className={`flex items-center space-x-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  link.isActive
                    ? 'bg-primary/10 text-primary font-semibold border border-primary/20'
                    : 'text-muted-foreground hover:text-foreground hover:bg-accent/60'
                }`}
              >
                <div className={`p-1.5 rounded-md ${link.isActive ? 'bg-primary/20 text-primary' : 'bg-muted text-muted-foreground'}`}>
                  {link.icon}
                </div>
                <span>{link.label}</span>
              </Link>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}
