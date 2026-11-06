/**
 * OperationsSummary component for PulseDesk.
 *
 * Refactored KPI section of the incident operations dashboard:
 * - Responsive compact grid (2 cols mobile, 3 cols tablet/desktop, 6 cols wide screen)
 * - 80px tall compact cards with 12px padding, 36px icon tile, 12px label, 24px number
 * - Cards ordered strictly by operational priority:
 *   1. SLA Breached
 *   2. Critical Incidents
 *   3. Open Incidents
 *   4. Unassigned Incidents
 *   5. SLA At Risk
 *   6. Active Escalations
 * - Color for meaning: Danger metrics (>0) get red border, tile & number; 0 values are muted gray
 * - Slim full-width row for "Total Incidents" below the 6-card grid
 * - All cards are clickable and filter the incident list with hover border contrast
 * - 12px border radius, 0.5px border, no shadows, no gradients
 */

import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldAlert,
  Flame,
  AlertTriangle,
  UserX,
  Clock,
  TriangleAlert,
  Layers,
  ChevronRight,
  type LucideIcon,
} from 'lucide-react';
import { useOperationsSummary } from '../hooks/useOperationsSummary';
import { useOperationsPriorityDistribution } from '../hooks/useOperationsPriorityDistribution';
import { OperationsErrorState } from './OperationsErrorState';
import { cn } from '../../../utils/cn';

interface KpiCardItem {
  id: string;
  label: string;
  value: number;
  icon: LucideIcon;
  href: string;
  type: 'danger' | 'warning' | 'neutral';
}

function formatValue(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

function getLinkLabel(label: string): string {
  const base = label.toLowerCase().replace(/\s+incidents$/i, '').trim();
  return `View ${base} incidents`;
}

function getErrorMessage(error: Error | unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

export function OperationsSummary() {
  const summaryQuery = useOperationsSummary();
  const distributionQuery = useOperationsPriorityDistribution();

  const isLoading = summaryQuery.isLoading || distributionQuery.isLoading;
  const error = summaryQuery.error || distributionQuery.error;

  const handleRetry = () => {
    void summaryQuery.refetch();
    void distributionQuery.refetch();
  };

  const summary = summaryQuery.data;
  const distribution = distributionQuery.data;

  // Total incidents computed from authoritative distribution breakdown
  const totalIncidents = useMemo(() => {
    if (!distribution) return 0;
    return distribution.low + distribution.medium + distribution.high + distribution.critical;
  }, [distribution]);

  // Priority ordered KPI items: SLA Breached, Critical, Open, Unassigned, SLA At Risk, Active Escalations
  const kpiItems = useMemo<KpiCardItem[]>(() => {
    return [
      {
        id: 'sla-breached',
        label: 'SLA Breached',
        value: summary?.sla_breached ?? 0,
        icon: ShieldAlert,
        href: '/app/incidents?sla_state=BREACHED',
        type: 'danger',
      },
      {
        id: 'critical-incidents',
        label: 'Critical Incidents',
        value: distribution?.critical ?? 0,
        icon: Flame,
        href: '/app/incidents?priority=P1',
        type: 'danger',
      },
      {
        id: 'open-incidents',
        label: 'Open Incidents',
        value: summary?.open_incidents ?? 0,
        icon: AlertTriangle,
        href: '/app/incidents',
        type: 'neutral',
      },
      {
        id: 'unassigned-incidents',
        label: 'Unassigned Incidents',
        value: summary?.unassigned_incidents ?? 0,
        icon: UserX,
        href: '/app/incidents?assignee=unassigned',
        type: 'warning',
      },
      {
        id: 'sla-at-risk',
        label: 'SLA At Risk',
        value: summary?.sla_at_risk ?? 0,
        icon: Clock,
        href: '/app/incidents?sla_state=AT_RISK',
        type: 'warning',
      },
      {
        id: 'active-escalations',
        label: 'Active Escalations',
        value: summary?.active_escalations ?? 0,
        icon: TriangleAlert,
        href: '/app/incidents?escalated=true',
        type: 'warning',
      },
    ];
  }, [summary, distribution]);

  if (error) {
    return (
      <section aria-labelledby="operations-summary-heading">
        <h2
          id="operations-summary-heading"
          className="mb-3 text-lg font-semibold text-foreground"
        >
          Summary
        </h2>
        <div className="rounded-[12px] border-[0.5px] border-border bg-card p-6 shadow-none">
          <OperationsErrorState
            description={getErrorMessage(error)}
            onRetry={handleRetry}
          />
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="operations-summary-heading" role="region">
      <h2
        id="operations-summary-heading"
        className="mb-3 text-lg font-semibold text-foreground"
      >
        Summary
      </h2>

      {/* 6-Card Priority Ordered Grid */}
      <div
        className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3"
        aria-label="Incident summary metrics"
      >
        {isLoading
          ? Array.from({ length: 6 }).map((_, index) => (
              <div
                key={index}
                className="flex items-center gap-3 h-[80px] p-3 rounded-[12px] border-[0.5px] border-border bg-card shadow-none animate-pulse"
                aria-hidden="true"
              >
                <div className="h-9 w-9 rounded-lg bg-muted shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-16 rounded bg-muted" />
                  <div className="h-6 w-10 rounded bg-muted" />
                </div>
              </div>
            ))
          : kpiItems.map((item) => {
              const Icon = item.icon;
              const isZero = item.value === 0;
              const isDanger = item.type === 'danger';
              const isNeutral = item.type === 'neutral';

              // Card styling according to value and type rules
              let cardBorderClass = 'border-border/60 hover:border-foreground/40';
              let iconTileClass = 'bg-muted/60 text-muted-foreground/60';
              let numberClass = 'text-muted-foreground/60';

              if (!isZero) {
                if (isDanger) {
                  // Danger type above 0: red border, red icon tile, red number
                  cardBorderClass = 'border-red-500/50 hover:border-red-500';
                  iconTileClass = 'bg-red-500/15 text-red-500 dark:text-red-400';
                  numberClass = 'text-red-500 dark:text-red-400';
                } else if (isNeutral) {
                  // Open Incidents: neutral accent
                  cardBorderClass = 'border-border hover:border-foreground/40';
                  iconTileClass = 'bg-primary/10 text-primary';
                  numberClass = 'text-foreground';
                } else {
                  // Warning type above 0
                  cardBorderClass = 'border-border hover:border-amber-500/50';
                  iconTileClass = 'bg-amber-500/10 text-amber-500 dark:text-amber-400';
                  numberClass = 'text-foreground';
                }
              }

              return (
                <Link
                  key={item.id}
                  to={item.href}
                  className={cn(
                    'group relative flex items-center gap-3 h-[80px] p-3 rounded-[12px] border-[0.5px] bg-card shadow-none transition-colors duration-150 cursor-pointer focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1',
                    cardBorderClass
                  )}
                  aria-label={getLinkLabel(item.label)}
                >
                  <div
                    className={cn(
                      'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors',
                      iconTileClass
                    )}
                    aria-hidden="true"
                  >
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0 flex-1 flex flex-col justify-center">
                    <p className="text-xs font-medium text-muted-foreground truncate">
                      {item.label}
                    </p>
                    <p className={cn('text-2xl font-medium tabular-nums leading-tight', numberClass)}>
                      {formatValue(item.value)}
                    </p>
                  </div>
                </Link>
              );
            })}
      </div>

      {/* Slim Full-Width Total Incidents Row */}
      {isLoading ? (
        <div
          className="mt-3 flex items-center justify-between w-full h-[48px] px-4 py-2.5 rounded-[12px] border-[0.5px] border-border bg-card shadow-none animate-pulse"
          aria-hidden="true"
        >
          <div className="flex items-center gap-3">
            <div className="h-7 w-7 rounded-lg bg-muted shrink-0" />
            <div className="h-3 w-24 rounded bg-muted" />
          </div>
          <div className="h-6 w-10 rounded bg-muted" />
        </div>
      ) : (
        <Link
          to="/app/incidents"
          className="mt-3 flex items-center justify-between w-full px-4 py-2.5 rounded-[12px] border-[0.5px] border-border/80 bg-card shadow-none transition-colors duration-150 hover:border-foreground/40 hover:bg-accent/20 cursor-pointer group focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1"
          aria-label="View total incidents"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={cn(
                'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors',
                totalIncidents > 0
                  ? 'bg-muted/80 text-foreground'
                  : 'bg-muted/40 text-muted-foreground/60'
              )}
              aria-hidden="true"
            >
              <Layers className="h-4 w-4" />
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-medium text-muted-foreground">
                Total Incidents
              </span>
              <span className="text-[11px] text-muted-foreground/60 hidden sm:inline">
                • Overall operational incident volume across organization
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'text-2xl font-medium tabular-nums leading-tight',
                totalIncidents > 0 ? 'text-foreground' : 'text-muted-foreground/60'
              )}
            >
              {formatValue(totalIncidents)}
            </span>
            <ChevronRight
              className="h-4 w-4 text-muted-foreground/60 group-hover:text-foreground group-hover:translate-x-0.5 transition-all"
              aria-hidden="true"
            />
          </div>
        </Link>
      )}
    </section>
  );
}
