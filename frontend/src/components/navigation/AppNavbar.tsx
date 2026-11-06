/**
 * AppNavbar component for PulseDesk application shell.
 * 
 * The application navbar is specifically for the authenticated application shell.
 * It contains appropriate authenticated-app controls including:
 * - PulseDesk branding
 * - Mobile menu trigger
 * - Organization switcher placement
 * - User menu
 * - Theme switcher
 * - Responsive behavior
 * 
 * This is distinct from the public Navbar used on landing pages.
 */

import { Link } from 'react-router-dom';
import { Menu, ShieldCheck } from 'lucide-react';
import { Button } from '../ui/Button';
import { OrganizationSwitcher } from './OrganizationSwitcher';
import { UserMenu } from './UserMenu';
import { NotificationBell } from './NotificationBell';
import { ThemeSwitcher } from '../theme/ThemeSwitcher';
import { useAuth } from '../../features/auth/hooks/useAuth';
import { cn } from '../../utils/cn';

interface AppNavbarProps {
  /** Callback to toggle mobile sidebar */
  onMobileMenuToggle: () => void;
  /** Whether mobile sidebar is currently open */
  isMobileMenuOpen?: boolean;
  /** Callback to collapse or expand the desktop sidebar */
  onSidebarToggle: () => void;
  /** Whether the desktop sidebar is collapsed */
  isSidebarCollapsed: boolean;
}

export function AppNavbar({
  onMobileMenuToggle,
  isMobileMenuOpen = false,
  onSidebarToggle,
  isSidebarCollapsed,
}: AppNavbarProps) {
  const { authState } = useAuth();
  const user = authState.user;
  const isStaff = Boolean(user?.is_staff || user?.is_superuser);

  return (
    <header
      className={cn(
        'sticky top-0 z-50 w-full shrink-0 border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/60'
      )}
    >
      <div className="flex h-16 items-center justify-between px-4 md:px-6">
        {/* Left side: navigation triggers and branding */}
        <div className="flex items-center gap-4">
          {/* Mobile menu trigger wrapped in div to guarantee md:hidden responsiveness */}
          <div className="block md:hidden">
            <Button
              variant="ghost"
              size="sm"
              onClick={onMobileMenuToggle}
              aria-label={isMobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={isMobileMenuOpen}
            >
              <Menu className="h-5 w-5" />
            </Button>
          </div>

          {/* Desktop sidebar toggle */}
          <Button
            variant="ghost"
            size="sm"
            onClick={onSidebarToggle}
            aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!isSidebarCollapsed}
            aria-controls="desktop-sidebar"
            className="hidden md:inline-flex"
          >
            <Menu className="h-5 w-5" />
          </Button>

          {/* Branding with Home Navigation */}
          <Link
            to="/"
            className="flex items-center gap-2 group hover:opacity-90 transition-opacity focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 rounded-lg"
            title="Return to PulseDesk Home"
            aria-label="PulseDesk Home"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground group-hover:scale-105 transition-transform shadow-2xs">
              <span className="text-lg font-bold">P</span>
            </div>
            <span className="hidden sm:block text-lg font-semibold text-foreground tracking-tight">
              PulseDesk
            </span>
          </Link>
        </div>

        {/* Right side: Platform entry, Organization switcher, notifications, theme, and user menu */}
        <div className="flex items-center gap-2">
          {/* Platform Admin Button (Visible only to platform staff / superusers) */}
          {isStaff && (
            <Link
              to="/app/platform"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20 transition-all hover:scale-[1.02] shadow-2xs"
              aria-label="Navigate to Platform Administration"
            >
              <ShieldCheck className="h-4 w-4 text-primary" />
              <span>Platform</span>
            </Link>
          )}

          {/* Organization switcher */}
          <div className="flex items-center">
            <OrganizationSwitcher />
          </div>

          {/* Notifications */}
          <NotificationBell />

          {/* Theme switcher */}
          <ThemeSwitcher />

          {/* User menu */}
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
