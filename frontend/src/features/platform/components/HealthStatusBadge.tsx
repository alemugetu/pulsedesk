/**
 * Health Status Badge Component.
 * Visual status indicator for overall system and individual services.
 * Phase 02B - Platform Health Frontend.
 */

import { CheckCircle2, AlertTriangle, AlertCircle } from 'lucide-react';
import type { HealthStatus } from '../types/platformHealth';
import { cn } from '../../../utils/cn';

interface HealthStatusBadgeProps {
  status: HealthStatus;
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  showIcon?: boolean;
  className?: string;
}

export function HealthStatusBadge({
  status,
  label,
  size = 'md',
  showIcon = true,
  className,
}: HealthStatusBadgeProps) {
  const config = {
    healthy: {
      color:
        'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
      dotColor: 'bg-emerald-500',
      Icon: CheckCircle2,
      defaultLabel: 'Healthy',
    },
    degraded: {
      color:
        'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60',
      dotColor: 'bg-amber-500 animate-pulse',
      Icon: AlertTriangle,
      defaultLabel: 'Degraded',
    },
    unhealthy: {
      color:
        'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60',
      dotColor: 'bg-rose-500 animate-pulse',
      Icon: AlertCircle,
      defaultLabel: 'Unhealthy',
    },
  }[status] || {
    color: 'bg-muted text-muted-foreground border-border',
    dotColor: 'bg-muted-foreground',
    Icon: AlertCircle,
    defaultLabel: 'Unknown',
  };

  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5 gap-1',
    md: 'text-xs font-semibold px-2.5 py-1 gap-1.5',
    lg: 'text-sm font-semibold px-3.5 py-1.5 gap-2',
  }[size];

  const iconSizes = {
    sm: 'w-3 h-3',
    md: 'w-3.5 h-3.5',
    lg: 'w-4 h-4',
  }[size];

  const displayLabel = label || config.defaultLabel;
  const { Icon } = config;

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border font-medium transition-colors shadow-2xs',
        config.color,
        sizeClasses,
        className
      )}
      role="status"
      aria-label={`Status: ${displayLabel}`}
    >
      <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', config.dotColor)} />
      {showIcon && <Icon className={cn('shrink-0', iconSizes)} />}
      <span className="capitalize">{displayLabel}</span>
    </span>
  );
}
