/**
 * Sidebar component for PulseDesk application shell.
 * 
 * Provides scalable navigation structure for the authenticated application.
 * Consumes the centralized navigation configuration from navigation.ts.
 * 
 * Features:
 * - Active route indication with subtle styling
 * - Accessible navigation with keyboard support
 * - Icons from lucide-react
 * - Tooltip support
 * - Desktop layout
 * - Extensible for future phases (Organizations, Incidents, Operations, Reports, Settings, Audit)
 */

import { NavLink, Link, useLocation } from 'react-router-dom';
import { ShieldCheck, Globe } from 'lucide-react';
import { navigationGroups } from '../../features/navigation/navigation';
import { useOptionalOrganizationContext } from '../../features/organizations/context/organizationContextDef';
import { usePermissions } from '../../features/permissions';
import { OrganizationBrand } from '../../features/organizations/components/OrganizationBrand';
import { cn } from '../../utils/cn';

interface SidebarProps {
  /** Additional CSS classes */
  className?: string;
  /** Whether to show the compact icon-only desktop navigation */
  isCollapsed?: boolean;
}

export function Sidebar({ className, isCollapsed = false }: SidebarProps) {
  const location = useLocation();
  const orgContext = useOptionalOrganizationContext();
  const currentOrganization = orgContext?.currentOrganization ?? null;
  const { hasPermission, isStaff } = usePermissions();

  // Filter navigation items by permission
  const visibleGroups = navigationGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (!item.requiredPermission) return true;
        return hasPermission(item.requiredPermission);
      }),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <aside
      className={cn(
        'hidden h-full min-h-0 shrink-0 flex-col overflow-hidden border-r border-border bg-card md:flex',
        'transition-[width] duration-200 ease-in-out',
        isCollapsed ? 'w-16' : 'w-64',
        className
      )}
      id="desktop-sidebar"
      aria-label="Main navigation"
    >
      {currentOrganization && (
        <div className={cn('px-3.5 py-3 border-b border-border bg-card/50', isCollapsed && 'px-2 flex justify-center')}>
          <Link
            to="/app"
            title={`Organization: ${currentOrganization.name} (App Home)`}
            aria-label={`${currentOrganization.name} Home`}
            className="block hover:opacity-85 transition-opacity"
          >
            <OrganizationBrand
              organizationId={currentOrganization.id}
              organizationName={currentOrganization.name}
              size={isCollapsed ? 'sm' : 'md'}
              showName={!isCollapsed}
              nameClassName="text-sm font-medium text-foreground truncate"
            />
          </Link>
        </div>
      )}

      <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {visibleGroups.map((group) => (
          <div key={group.id}>
            {group.label && (
              <h3
                className={cn(
                  'px-3 mb-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider',
                  isCollapsed && 'sr-only'
                )}
              >
                {group.label}
              </h3>
            )}
            <ul className="space-y-1" role="list">
              {group.items.map((item) => (
                <li key={item.id}>
                  <SidebarNavLink
                    item={item}
                    currentPath={location.pathname}
                    isCollapsed={isCollapsed}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}

        {isStaff && (
          <div className="pt-2 border-t border-border">
            <h3
              className={cn(
                'px-3 mb-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider',
                isCollapsed && 'sr-only'
              )}
            >
              Platform
            </h3>
            <ul className="space-y-1" role="list">
              <li>
                <NavLink
                  to="/app/platform"
                  className={({ isActive }) =>
                    cn(
                      'group flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-primary/10 text-primary border border-primary/20 font-semibold shadow-2xs'
                        : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                      isCollapsed && 'justify-center px-2'
                    )
                  }
                  title={isCollapsed ? 'Platform' : undefined}
                  aria-label="Navigate to Platform Administration"
                >
                  <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
                  {!isCollapsed && <span>Platform</span>}
                </NavLink>
              </li>
            </ul>
          </div>
        )}
      </nav>

      {/* Footer navigation section */}
      <div className={cn('border-t border-border space-y-2', isCollapsed ? 'p-2 text-center' : 'p-3')}>
        <Link
          to="/"
          className={cn(
            'group flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground transition-colors',
            isCollapsed && 'justify-center px-2'
          )}
          title="Return to Public Website Home"
          aria-label="Website Home"
        >
          <Globe className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary transition-colors" />
          {!isCollapsed && <span>Website Home</span>}
        </Link>
        <div className={cn('text-[11px] text-muted-foreground px-3', isCollapsed && 'sr-only')}>
          PulseDesk v1.0.0
        </div>
      </div>
    </aside>
  );
}

interface SidebarNavLinkProps {
  item: {
    id: string;
    label: string;
    path: string;
    icon: React.ComponentType<{ className?: string }>;
    disabled?: boolean;
    badge?: number | string;
    ariaLabel?: string;
  };
  currentPath: string;
  isCollapsed: boolean;
}

function SidebarNavLink({ item, currentPath, isCollapsed }: SidebarNavLinkProps) {
  const Icon = item.icon;
  const isActive = currentPath === item.path || currentPath.startsWith(`${item.path}/`);

  return (
    <NavLink
      to={item.path}
      className={({ isActive: isLinkActive }) =>
        cn(
          'flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors',
          'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-inset',
          'relative',
          isCollapsed && 'justify-center px-2',
          // Active state styling - subtle background instead of hard border
          isLinkActive
            ? 'bg-accent text-foreground'
            : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground',
          // Disabled state
          item.disabled && 'opacity-50 cursor-not-allowed hover:bg-transparent'
        )
      }
      aria-label={item.ariaLabel || item.label}
      title={isCollapsed ? item.label : undefined}
      aria-current={isActive ? 'page' : undefined}
      onClick={(e) => {
        if (item.disabled) {
          e.preventDefault();
        }
      }}
    >
      <Icon className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
      <span className={cn('flex-1', isCollapsed && 'sr-only')}>{item.label}</span>
      {item.badge && !isCollapsed && (
        <span
          className={cn(
            'inline-flex items-center justify-center px-2 py-0.5 text-xs font-medium rounded-full',
            isActive
              ? 'bg-primary text-primary-foreground'
              : 'bg-muted text-muted-foreground'
          )}
          aria-label={`${item.badge} items`}
        >
          {item.badge}
        </span>
      )}
      {item.disabled && (
        <span className="sr-only">(Coming Soon)</span>
      )}
    </NavLink>
  );
}
