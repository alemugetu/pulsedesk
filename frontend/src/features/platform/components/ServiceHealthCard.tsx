/**
 * Service Health Card Component.
 * Displays operational telemetry, probe latency, and subsystem details for infrastructure services.
 * Phase 02B - Platform Health Frontend.
 */

import React from 'react';
import { ChevronRight, Clock, Info } from 'lucide-react';
import { Card, CardContent } from '../../../components/ui/Card';
import { HealthStatusBadge } from './HealthStatusBadge';
import type { HealthStatus } from '../types/platformHealth';
import { cn } from '../../../utils/cn';

interface ServiceDetailItem {
  label: string;
  value: React.ReactNode;
}

interface ServiceHealthCardProps {
  title: string;
  subtitle: string;
  icon: React.ElementType;
  iconGradient: string;
  status: HealthStatus;
  latencyMs?: number | null;
  message: string;
  details?: ServiceDetailItem[];
  badgeLabel?: string;
  className?: string;
  onInspect?: () => void;
}

export function ServiceHealthCard({
  title,
  subtitle,
  icon: Icon,
  iconGradient,
  status,
  latencyMs,
  message,
  details = [],
  badgeLabel,
  className,
  onInspect,
}: ServiceHealthCardProps) {
  // Determine latency quality coloration
  const getLatencyBadge = (latency: number | null | undefined) => {
    if (latency === null || latency === undefined) {
      return { text: 'N/A', color: 'text-muted-foreground' };
    }
    if (latency < 100) {
      return { text: `${latency.toFixed(1)} ms`, color: 'text-emerald-600 dark:text-emerald-400 font-semibold' };
    }
    if (latency < 1000) {
      return { text: `${latency.toFixed(1)} ms`, color: 'text-amber-600 dark:text-amber-400 font-semibold' };
    }
    return { text: `${(latency / 1000).toFixed(2)} s`, color: 'text-rose-600 dark:text-rose-400 font-semibold' };
  };

  const latencyInfo = getLatencyBadge(latencyMs);

  return (
    <Card
      className={cn(
        'group relative overflow-hidden transition-all duration-200 hover:shadow-md border-border/80 bg-card/90 backdrop-blur-xs',
        className
      )}
    >
      <CardContent className="p-5 space-y-4">
        {/* Header: Icon, Titles, & Status Badge */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                'w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-sm shrink-0 bg-gradient-to-tr',
                iconGradient
              )}
            >
              <Icon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-foreground text-sm tracking-tight group-hover:text-primary transition-colors">
                {title}
              </h3>
              <p className="text-xs text-muted-foreground">{subtitle}</p>
            </div>
          </div>
          <HealthStatusBadge status={status} label={badgeLabel} size="sm" />
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/60">
          {/* Latency Box */}
          <div className="bg-muted/40 rounded-lg p-2.5 flex flex-col justify-between">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
              <Clock className="w-3.5 h-3.5" />
              <span>Probe Latency</span>
            </div>
            <p className={cn('text-sm', latencyInfo.color)}>{latencyInfo.text}</p>
          </div>

          {/* Primary Detail Box */}
          {details[0] && (
            <div className="bg-muted/40 rounded-lg p-2.5 flex flex-col justify-between overflow-hidden">
              <span className="text-xs text-muted-foreground mb-1 truncate">
                {details[0].label}
              </span>
              <div className="text-sm font-semibold text-foreground truncate">
                {details[0].value}
              </div>
            </div>
          )}
        </div>

        {/* Secondary Details (if any) */}
        {details.length > 1 && (
          <div className="space-y-1.5 pt-1 text-xs">
            {details.slice(1).map((item, idx) => (
              <div key={idx} className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">{item.label}:</span>
                <span className="font-medium text-foreground text-right truncate max-w-[65%]">
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Diagnostic Footer Note & Inspect Action */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/50 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5 truncate">
            <Info className="w-3.5 h-3.5 shrink-0 text-muted-foreground/70" />
            <p className="leading-relaxed truncate" title={message}>
              {message}
            </p>
          </div>
          {onInspect && (
            <button
              type="button"
              onClick={onInspect}
              className="text-[11px] font-semibold text-primary hover:text-primary/80 shrink-0 flex items-center gap-0.5 transition-colors cursor-pointer"
              aria-label={`Inspect ${title} diagnostics`}
            >
              <span>Inspect</span>
              <ChevronRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
